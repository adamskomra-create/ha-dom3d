"""Dom - prosty panel domu dla rodziny i admina (dodatek Home Assistant).

Ingress (panel w HA) -> ten serwer:
  /                         aplikacja (styl Tesla x Apple, jasny w dzień, ciemny nocą)
  api/me                    kto ogląda (admin czy rodzina)
  api/settings              GET ustawienia / PUT (tylko admin)
  api/ws                    most websocket do Home Assistant (stany, rejestry, usługi)
  api/camera/<encja>        klatka z kamery (camera_proxy, ?w= szerokość)
  api/stream/<encja>        obraz na żywo MJPEG (camera_proxy_stream)
  api/hls/<encja>           adres HLS z HA (camera/stream) dla Safari i iPhone
  api/snapshot/<encja>      POST: zrzut do /media/dom-panel/<kamera>/ (opcjonalnie wycięty kadr)
  api/shots                 lista zrzutów; api/shots/<plik> GET/DELETE (?w= miniatura)
  api/events                zdarzenia Frigate (integracja frigate w HA)
  api/events/<id>/<plik>    miniatura, klatka i klip zdarzenia (proxy powiadomień Frigate)
  api/calendar              wydarzenia ze wszystkich kalendarzy w zakresie dat
  api/history               historia encji (wykresy)

Dane domu zostają w Home Assistant. Ustawienia panelu: /data/settings.json. Zrzuty: /media/dom-panel.
"""
import asyncio
import io
import json
import logging
import os
import re
import shutil
import time
from urllib.parse import quote

from aiohttp import web, WSMsgType, ClientSession, ClientTimeout

try:
    from PIL import Image
except Exception:  # noqa
    Image = None

LOG = logging.getLogger("dom")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

VERSION = "0.2.87"
DEV = os.environ.get("DOM_DEV") == "1"
HERE = os.path.dirname(os.path.abspath(__file__))
WWW = os.path.join(HERE, "www")
DATA = os.environ.get("DOM_DATA", os.path.join(HERE, "..", "devdata") if DEV else "/data")
SETTINGS = os.path.join(DATA, "settings.json")
PORT = int(os.environ.get("DOM_PORT", "8098"))
HA_WS = os.environ.get("DOM_HA_WS", "ws://supervisor/core/websocket")
HA_API = os.environ.get("DOM_HA_API", "http://supervisor/core/api")
MEDIA = os.environ.get("DOM_MEDIA", os.path.join(DATA, "media") if DEV else "/media/dom-panel")
THUMBS = os.path.join(DATA, "thumbs")

FAMILY_DOMAINS = {"light", "switch", "cover", "climate", "scene", "script", "button", "input_boolean", "fan", "vacuum", "media_player",
                  "music_assistant"}
WS_ALLOWED = {"config/area_registry/list", "config/floor_registry/list",
              "config/entity_registry/list_for_display", "config/device_registry/list"}

os.makedirs(DATA, exist_ok=True)


def _token():
    t = os.environ.get("SUPERVISOR_TOKEN") or os.environ.get("HASSIO_TOKEN") or os.environ.get("DOM_TOKEN")
    if t:
        return t
    for p in ("/run/s6/container_environment/SUPERVISOR_TOKEN", "/var/run/s6/container_environment/SUPERVISOR_TOKEN"):
        if os.path.exists(p):
            return open(p).read().strip()
    return None


TOKEN = _token()


def load_settings():
    if os.path.exists(SETTINGS):
        try:
            with open(SETTINGS, encoding="utf-8") as fh:
                return json.load(fh)
        except Exception:  # noqa
            LOG.warning("Uszkodzony settings.json - używam domyślnych")
    return {"map": {}, "admins": []}


def save_settings(data):
    tmp = SETTINGS + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
    os.replace(tmp, SETTINGS)


# ------------------------------------------------------------------ most do HA


class HABridge:
    def __init__(self):
        self.states = {}
        self.registry = {}
        self.users = {}
        self.clients = {}
        self.ws = None
        self.pending = {}
        self.next_id = 10
        self.connected = False
        self._reg_task = None

    async def run(self):
        if not TOKEN:
            LOG.warning("Brak tokenu - tryb bez Home Assistant")
            return
        while True:
            try:
                async with ClientSession() as s:
                    async with s.ws_connect(HA_WS, heartbeat=30, max_msg_size=0) as ws:
                        self.ws = ws
                        await self._handshake(ws)
                        self.connected = True
                        LOG.info("Połączono z Home Assistant (%d encji)", len(self.states))
                        reader = asyncio.create_task(self._reader(ws))
                        await self.load_registry()
                        await self.load_users()
                        await self.broadcast({"type": "states", "states": list(self.states.values())})
                        await self.broadcast({"type": "registry", **self.registry})
                        await reader
            except asyncio.CancelledError:
                raise
            except Exception as e:  # noqa
                LOG.warning("HA websocket: %s", e)
            self.connected = False
            self.ws = None
            await asyncio.sleep(5)

    async def _reader(self, ws):
        async for msg in ws:
            if msg.type == WSMsgType.TEXT:
                await self._on_msg(json.loads(msg.data))
            elif msg.type in (WSMsgType.CLOSED, WSMsgType.ERROR):
                break

    async def _handshake(self, ws):
        await ws.receive_json()
        await ws.send_json({"type": "auth", "access_token": TOKEN})
        m = await ws.receive_json()
        if m.get("type") != "auth_ok":
            raise RuntimeError("auth: %s" % m)
        await ws.send_json({"id": 1, "type": "get_states"})
        while True:
            m = await ws.receive_json()
            if m.get("id") == 1:
                self.states = {s["entity_id"]: s for s in m.get("result", [])}
                break
        await ws.send_json({"id": 2, "type": "subscribe_events", "event_type": "state_changed"})
        # nowe encje (np. ekran-głośnik w Music Assistant) - panel dostaje świeży rejestr
        await ws.send_json({"id": 3, "type": "subscribe_events", "event_type": "entity_registry_updated"})

    async def load_registry(self):
        out = {}
        for key, cmd in (("areas", "config/area_registry/list"), ("floors", "config/floor_registry/list"),
                         ("entities", "config/entity_registry/list_for_display"),
                         ("devices", "config/device_registry/list")):
            res = await self.call({"type": cmd})
            r = res.get("result") if res.get("success") else None
            if key == "entities" and isinstance(r, dict):
                r = r.get("entities", [])
            if key == "devices" and isinstance(r, list):
                r = [{"id": d.get("id"), "area_id": d.get("area_id"), "name": d.get("name_by_user") or d.get("name")} for d in r]
            out[key] = r or []
        self.registry = out

    async def load_users(self):
        res = await self.call({"type": "config/auth/list"})
        if res.get("success"):
            self.users = {u["id"]: u for u in res.get("result", [])}
            LOG.info("Użytkownicy HA: %d", len(self.users))
        else:
            LOG.warning("Nie mogę odczytać listy użytkowników: %s", res.get("error"))

    async def _on_msg(self, m):
        if m.get("type") == "event" and m["event"].get("event_type") == "entity_registry_updated":
            if not self._reg_task or self._reg_task.done():
                self._reg_task = asyncio.create_task(self._reload_registry_soon())
            return
        if m.get("type") == "event":
            d = m["event"]["data"]
            eid, new = d.get("entity_id"), d.get("new_state")
            if new is None:
                self.states.pop(eid, None)
            else:
                self.states[eid] = new
            await self.broadcast({"type": "state", "entity_id": eid, "state": new})
        elif m.get("type") == "result" and m.get("id") in self.pending:
            fut = self.pending.pop(m["id"])
            if not fut.done():
                fut.set_result(m)

    async def _reload_registry_soon(self):
        await asyncio.sleep(3)  # zmiany przychodzą seriami
        try:
            await self.load_registry()
            await self.broadcast({"type": "registry", **self.registry})
        except Exception as e:  # noqa
            LOG.warning("rejestr: %s", e)

    async def call(self, msg, timeout=20):
        if not self.ws:
            return {"success": False, "error": {"message": "Brak połączenia z Home Assistant"}}
        self.next_id += 1
        mid = self.next_id
        fut = asyncio.get_running_loop().create_future()
        self.pending[mid] = fut
        await self.ws.send_json({**msg, "id": mid})
        try:
            return await asyncio.wait_for(fut, timeout)
        except asyncio.TimeoutError:
            self.pending.pop(mid, None)
            return {"success": False, "error": {"message": "timeout"}}

    async def broadcast(self, payload):
        dead = []
        for c in list(self.clients):
            try:
                await c.send_json(payload)
            except Exception:  # noqa
                dead.append(c)
        for c in dead:
            self.clients.pop(c, None)


BRIDGE = HABridge()

# ------------------------------------------------------------------ kto ogląda


def viewer(request):
    uid = request.headers.get("X-Remote-User-Id")
    uname = request.headers.get("X-Remote-User-Name") or ""
    disp = request.headers.get("X-Remote-User-Display-Name") or uname
    if not uid:
        return {"id": None, "name": "dev" if DEV else "", "admin": DEV}
    settings = load_settings()
    admins = settings.get("admins") or []
    u = BRIDGE.users.get(uid)
    if u is not None:
        admin = "system-admin" in (u.get("group_ids") or []) or u.get("is_owner", False)
    elif admins:
        admin = uname in admins
    else:
        admin = True  # brak listy użytkowników i brak listy adminów - nie blokujemy właściciela
    return {"id": uid, "name": disp, "admin": bool(admin)}


# ------------------------------------------------------------------ REST do HA


async def ha_get(path, params=None, raw=False):
    if not TOKEN:
        raise web.HTTPServiceUnavailable(text="Brak połączenia z Home Assistant")
    async with ClientSession(timeout=ClientTimeout(total=20)) as s:
        async with s.get(HA_API + path, params=params, headers={"Authorization": "Bearer " + TOKEN}) as r:
            if raw:
                return r.status, r.headers.get("Content-Type", "image/jpeg"), await r.read()
            if r.status != 200:
                raise web.HTTPBadGateway(text="HA %s: %s" % (r.status, (await r.text())[:200]))
            return await r.json()


# ------------------------------------------------------------------ handlery


async def index(request):
    with open(os.path.join(WWW, "index.html"), encoding="utf-8") as fh:
        html = fh.read()
    html = html.replace('href="style.css"', 'href="style.css?v=%s"' % VERSION).replace('src="app.js"', 'src="app.js?v=%s"' % VERSION)
    return web.Response(text=html, content_type="text/html", headers={"Cache-Control": "no-store"})


async def me(request):
    return web.json_response({**viewer(request), "version": VERSION, "ha": BRIDGE.connected})


async def get_settings(request):
    return web.json_response(load_settings(), dumps=lambda o: json.dumps(o, ensure_ascii=False))


async def put_settings(request):
    if not viewer(request)["admin"]:
        raise web.HTTPForbidden(text="Tylko administrator")
    try:
        data = await request.json()
    except Exception:  # noqa
        raise web.HTTPBadRequest(text="Niepoprawny JSON")
    if not isinstance(data, dict):
        raise web.HTTPBadRequest(text="Oczekiwany obiekt")
    cur = load_settings()
    cur.update({k: v for k, v in data.items() if k in ("map", "admins", "scenes", "night", "frigate_instance", "sendspin_url", "spk_users", "bt", "bt_label", "pet_camera", "pet_name", "cam_slots", "cams_inside", "saver_off_until")})
    cur["saved"] = time.strftime("%Y-%m-%dT%H:%M:%S")
    save_settings(cur)
    await BRIDGE.broadcast({"type": "settings", "settings": cur})
    return web.json_response({"ok": True, "settings": cur})


def cam_eid(request):
    eid = request.match_info["eid"]
    if not eid.startswith("camera.") or (TOKEN and eid not in BRIDGE.states):
        raise web.HTTPNotFound()
    return eid


async def camera(request):
    eid = cam_eid(request)
    params = {}
    w = request.query.get("w")
    if w and w.isdigit():
        params["width"] = str(min(int(w), 3840))
    status, ctype, body = await ha_get("/camera_proxy/" + quote(eid), params=params or None, raw=True)
    if status != 200:
        raise web.HTTPBadGateway(text="Kamera niedostępna (%s)" % status)
    return web.Response(body=body, content_type=ctype.split(";")[0], headers={"Cache-Control": "no-store"})


async def proxy_stream(request, path, params=None, pass_range=False, timeout=None):
    """Przekazuje odpowiedź HA strumieniowo (MJPEG, klipy z obsługą Range)."""
    if not TOKEN:
        raise web.HTTPServiceUnavailable(text="Brak połączenia z Home Assistant")
    headers = {"Authorization": "Bearer " + TOKEN}
    if pass_range and request.headers.get("Range"):
        headers["Range"] = request.headers["Range"]
    async with ClientSession(timeout=ClientTimeout(total=timeout, sock_connect=10)) as sess:
        async with sess.get(HA_API + path, params=params, headers=headers) as r:
            if r.status >= 400:
                raise web.HTTPBadGateway(text="HA %s: %s" % (r.status, (await r.text())[:200]))
            out = web.StreamResponse(status=r.status)
            for h in ("Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "Last-Modified", "ETag"):
                if h in r.headers:
                    out.headers[h] = r.headers[h]
            out.headers["Cache-Control"] = "no-store"
            await out.prepare(request)
            try:
                async for chunk in r.content.iter_chunked(32768):
                    await out.write(chunk)
            except (ConnectionResetError, ConnectionError):
                pass
            return out


async def stream(request):
    eid = cam_eid(request)
    return await proxy_stream(request, "/camera_proxy_stream/" + quote(eid))


async def hls(request):
    eid = cam_eid(request)
    res = await BRIDGE.call({"type": "camera/stream", "entity_id": eid, "format": "hls"})
    url = (res.get("result") or {}).get("url") if res.get("success") else None
    return web.json_response({"url": url})


def media_path(rel):
    root = os.path.realpath(MEDIA)
    p = os.path.realpath(os.path.join(root, rel))
    if not p.startswith(root + os.sep) or not p.lower().endswith((".jpg", ".jpeg", ".mp4")):
        raise web.HTTPNotFound()
    return p


def _save_shot(path, data, crop):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if crop and Image is not None:
        im = Image.open(io.BytesIO(data))
        W, H = im.size
        x, y, w, h = (float(crop.get(k, 0)) for k in ("x", "y", "w", "h"))
        box = (max(0, int(x * W)), max(0, int(y * H)), min(W, int((x + w) * W)), min(H, int((y + h) * H)))
        if box[2] - box[0] > 8 and box[3] - box[1] > 8:
            im = im.crop(box)
            buf = io.BytesIO()
            im.convert("RGB").save(buf, "JPEG", quality=92)
            data = buf.getvalue()
    with open(path, "wb") as fh:
        fh.write(data)


async def snapshot(request):
    eid = cam_eid(request)
    crop = None
    data = None
    if request.content_type == "image/jpeg":
        # klatka z odtwarzacza w przeglądarce (pełna rozdzielczość strumienia); kadr w ?crop=x,y,w,h
        data = await request.read()
        if not data.startswith(b"\xff\xd8"):
            raise web.HTTPBadRequest(text="To nie jest JPEG")
        try:
            x, y, w, h = (float(n) for n in request.query.get("crop", "").split(","))
            crop = {"x": x, "y": y, "w": w, "h": h}
        except ValueError:
            crop = None
    elif request.can_read_body:
        try:
            body = await request.json()
            crop = body.get("crop") if isinstance(body, dict) else None
        except Exception:  # noqa
            crop = None
    if data is None:
        status, ctype, data = await ha_get("/camera_proxy/" + quote(eid), raw=True)
        if status != 200:
            raise web.HTTPBadGateway(text="Kamera niedostępna (%s)" % status)
    cam = eid.split(".", 1)[1]
    ts = time.time()
    name = time.strftime("%Y-%m-%d_%H-%M-%S", time.localtime(ts)) + ("_kadr" if crop else "") + ".jpg"
    rel = cam + "/" + name
    await asyncio.get_running_loop().run_in_executor(None, _save_shot, os.path.join(MEDIA, cam, name), data, crop)
    LOG.info("Zrzut %s (%s)", rel, viewer(request).get("name") or "?")
    return web.json_response({"file": rel, "camera": cam, "ts": ts, "crop": bool(crop), "thumb": "api/shots/" + quote(rel) + "?w=360"})


SHOW_TITLES = {"mikolaj": "Mikołaj", "elfy": "Elfy"}
SHOW_DIR = os.path.join(WWW, "santa")


def _save_show_clip(name):
    """Kopiuje filmik do galerii (MEDIA/<name>/) z aktualną datą, żeby był na górze listy."""
    src = os.path.join(SHOW_DIR, name + ".mp4")
    if not os.path.isfile(src):
        return False
    dst = os.path.join(MEDIA, name)
    os.makedirs(dst, exist_ok=True)
    shutil.copyfile(src, os.path.join(dst, name + ".mp4"))
    poster = os.path.join(SHOW_DIR, name + "_poster.jpg")
    if os.path.isfile(poster):
        shutil.copyfile(poster, os.path.join(dst, name + "_poster.jpg"))
    os.utime(os.path.join(dst, name + ".mp4"), None)
    return True


ALARM_TXT = "Uwaga! Wykryto intruza przed domem"
ALARM_MP3 = os.path.join(DATA, "alarm.mp3")


async def _alarm_audio():
    """Generuje (raz) polski komunikat głosowy przez TTS z HA i trzyma go w pliku."""
    if os.path.isfile(ALARM_MP3) and os.path.getsize(ALARM_MP3) > 1000:
        return True
    if not TOKEN:
        return False
    try:
        async with ClientSession(timeout=ClientTimeout(total=30)) as sess:
            async with sess.post(HA_API + "/tts_get_url", headers={"Authorization": "Bearer " + TOKEN},
                                 json={"engine_id": "tts.google_translate_pl_com", "message": ALARM_TXT, "language": "pl"}) as r:
                if r.status != 200:
                    LOG.warning("TTS get_url: %s", r.status)
                    return False
                url = (await r.json()).get("path") or (await r.json()).get("url") or ""
            path = "/" + url.split("/api/", 1)[1] if "/api/" in url else url
            async with sess.get(HA_API + path, headers={"Authorization": "Bearer " + TOKEN}) as r2:
                data = await r2.read()
                if r2.status != 200 or len(data) < 1000:
                    LOG.warning("TTS pobranie: %s %s", r2.status, len(data))
                    return False
        with open(ALARM_MP3, "wb") as fh:
            fh.write(data)
        return True
    except Exception as e:  # noqa
        LOG.warning("TTS: %s", e)
        return False


async def show_audio(request):
    if not await _alarm_audio():
        raise web.HTTPNotFound()
    return web.FileResponse(ALARM_MP3, headers={"Cache-Control": "max-age=86400"})


async def show_run(request):
    """Ukryte przyciski M (Mikołaj) i E (Elfy): zapis filmiku w galerii i pokaz na wszystkich otwartych panelach."""
    who = viewer(request)
    if not who.get("admin"):
        raise web.HTTPForbidden(text="Tylko administrator")
    key = request.match_info["name"]
    name = {"santa": "mikolaj", "elfy": "elfy"}.get(key)
    if not name:
        raise web.HTTPNotFound()
    ok = await asyncio.get_running_loop().run_in_executor(None, _save_show_clip, name)
    if not ok:
        return web.json_response({"ok": False, "error": "Brak filmiku " + name + ".mp4"}, status=404)
    if key == "santa":
        await _alarm_audio()
    await BRIDGE.broadcast({"type": "show", "name": key, "clip": "santa/" + name + ".mp4?v=" + VERSION, "ts": time.time()})
    LOG.info("Pokaz %s (%s)", key, who.get("name") or "?")
    return web.json_response({"ok": True})


def _list_shots(limit=150):
    out = []
    if not os.path.isdir(MEDIA):
        return out
    for cam in os.listdir(MEDIA):
        d = os.path.join(MEDIA, cam)
        if not os.path.isdir(d):
            continue
        for f in os.listdir(d):
            if f.lower().endswith(".mp4"):
                st = os.stat(os.path.join(d, f))
                base = f[:-4]
                out.append({"file": cam + "/" + f, "camera": cam, "ts": st.st_mtime, "size": st.st_size, "crop": False, "video": True,
                            "title": SHOW_TITLES.get(base.lower(), base),
                            "thumb": "api/shots/" + quote(cam + "/" + base + "_poster.jpg") + "?w=360"})
            elif f.lower().endswith((".jpg", ".jpeg")) and "_poster" not in f:
                st = os.stat(os.path.join(d, f))
                out.append({"file": cam + "/" + f, "camera": cam, "ts": st.st_mtime, "size": st.st_size, "crop": "_kadr" in f,
                            "thumb": "api/shots/" + quote(cam + "/" + f) + "?w=360"})
    out.sort(key=lambda x: -x["ts"])
    return out[:limit]


async def shots(request):
    return web.json_response(await asyncio.get_running_loop().run_in_executor(None, _list_shots))


def _thumb(path, w):
    key = "%s_%d_%d.jpg" % (path.replace(os.sep, "_"), w, int(os.path.getmtime(path)))
    tp = os.path.join(THUMBS, key)
    if not os.path.exists(tp):
        os.makedirs(THUMBS, exist_ok=True)
        im = Image.open(path)
        im.thumbnail((w, w * 2))
        im.convert("RGB").save(tp, "JPEG", quality=80)
    return tp


async def shot_get(request):
    p = media_path(request.match_info["path"])
    if not os.path.isfile(p):
        raise web.HTTPNotFound()
    w = request.query.get("w")
    if w and w.isdigit() and Image is not None:
        try:
            p = await asyncio.get_running_loop().run_in_executor(None, _thumb, p, min(int(w), 1200))
        except Exception as e:  # noqa
            LOG.warning("Miniatura: %s", e)
    name = os.path.basename(request.match_info["path"])
    return web.FileResponse(p, headers={"Cache-Control": "max-age=3600", "Content-Disposition": 'inline; filename="%s"' % name})


async def shot_delete(request):
    p = media_path(request.match_info["path"])
    if os.path.isfile(p):
        os.remove(p)
        LOG.info("Usunięto zrzut %s (%s)", request.match_info["path"], viewer(request).get("name") or "?")
    return web.json_response({"ok": True})


EV_CACHE = {"at": 0, "data": []}
EV_SEEN = {}


def frigate_instance():
    inst = load_settings().get("frigate_instance")
    if inst:
        return inst
    for eid, st in list(BRIDGE.states.items()):
        if eid.startswith("camera.") and (st.get("attributes") or {}).get("client_id"):
            return st["attributes"]["client_id"]
    return "frigate"


def has_frigate():
    return any(eid.startswith("camera.") and (st.get("attributes") or {}).get("camera_name") for eid, st in list(BRIDGE.states.items()))


def _ev(e):
    d = e.get("data") or {}
    score = e.get("top_score") or d.get("top_score") or d.get("score") or e.get("score")
    return {"id": e.get("id"), "camera": e.get("camera"), "label": e.get("label"), "sub_label": e.get("sub_label"),
            "score": score, "start": e.get("start_time"), "end": e.get("end_time"), "has_clip": bool(e.get("has_clip")),
            "has_snapshot": bool(e.get("has_snapshot")), "zones": e.get("zones") or []}


async def fetch_events(limit=40, cam=None, after=None):
    msg = {"type": "frigate/events/get", "instance_id": frigate_instance(), "limit": limit,
           "after": int(after if after is not None else time.time() - 3 * 86400)}
    if cam:
        msg["cameras"] = [cam]
    res = await BRIDGE.call(msg)
    if not res.get("success"):
        raise RuntimeError((res.get("error") or {}).get("message") or "frigate")
    raw = res.get("result")
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except ValueError:
            raw = []
    return [_ev(e) for e in (raw or []) if isinstance(e, dict) and e.get("id")]


async def events(request):
    limit = min(int(request.query.get("limit", "40") or 40), 200)
    cam = request.query.get("camera")
    if time.time() - EV_CACHE["at"] < 20 and not cam and len(EV_CACHE["data"]) >= limit:
        return web.json_response(EV_CACHE["data"][:limit])
    try:
        out = await fetch_events(limit, cam)
    except Exception as e:  # noqa
        LOG.info("Zdarzenia Frigate niedostępne: %s", e)
        return web.json_response([])
    if not cam:
        EV_CACHE.update(at=time.time(), data=out)
    return web.json_response(out)


async def event_watch():
    """Co kilka sekund pyta Frigate o nowe zdarzenia i wysyła je do otwartych paneli (alert z bramy bez MQTT)."""
    first = True
    while True:
        await asyncio.sleep(4)
        if not (BRIDGE.connected and BRIDGE.clients and has_frigate()):
            continue
        try:
            evs = await fetch_events(15, after=time.time() - 600)
        except Exception:  # noqa
            await asyncio.sleep(20)
            continue
        for e in reversed(evs):
            key = (e["end"] or 0, e["has_snapshot"])
            if EV_SEEN.get(e["id"]) == key:
                continue
            new = e["id"] not in EV_SEEN
            EV_SEEN[e["id"]] = key
            if not first:
                await BRIDGE.broadcast({"type": "fevent", "event": e, "new": new})
                EV_CACHE["at"] = 0
        first = False
        if len(EV_SEEN) > 400:
            for k in list(EV_SEEN)[:200]:
                EV_SEEN.pop(k, None)


async def event_file(request):
    eid = request.match_info["id"]
    what = request.match_info["what"]
    if not all(c.isalnum() or c in "-._" for c in eid):
        raise web.HTTPNotFound()
    inst = frigate_instance()
    base = "/frigate/" + (quote(inst) + "/" if inst and inst != "frigate" else "") + "notifications/" + quote(eid)
    if what == "clip.mp4":
        cam = request.query.get("camera", "")
        if not cam or not all(c.isalnum() or c in "-_" for c in cam):
            raise web.HTTPNotFound()
        return await proxy_stream(request, base + "/" + quote(cam) + "/clip.mp4", pass_range=True, timeout=120)
    if what not in ("thumbnail.jpg", "snapshot.jpg"):
        raise web.HTTPNotFound()
    status, ctype, body = await ha_get(base + "/" + what, raw=True)
    if status != 200:
        raise web.HTTPNotFound()
    return web.Response(body=body, content_type=ctype.split(";")[0], headers={"Cache-Control": "max-age=86400"})


FC_CACHE = {}


async def forecast(request):
    """Prognoza dzienna z encji pogody (weather.get_forecasts), w pamięci na 20 minut."""
    eid = request.query.get("entity", "")
    if not eid.startswith("weather.") or eid not in BRIDGE.states:
        raise web.HTTPNotFound(text="Brak encji pogody")
    now = time.time()
    hit = FC_CACHE.get(eid)
    if hit and now - hit[0] < 1200:
        return web.json_response(hit[1])
    res = await BRIDGE.call({"type": "call_service", "domain": "weather", "service": "get_forecasts",
                             "service_data": {"entity_id": eid, "type": "daily"}, "return_response": True})
    if not res.get("success"):
        return web.json_response(hit[1] if hit else [])
    fc = (((res.get("result") or {}).get("response") or {}).get(eid) or {}).get("forecast") or []
    keys = ("datetime", "condition", "temperature", "templow", "precipitation", "precipitation_probability")
    out = [{k: f.get(k) for k in keys} for f in fc[:7]]
    FC_CACHE[eid] = (now, out)
    return web.json_response(out)


async def calendar(request):
    start = request.query.get("start")
    end = request.query.get("end")
    if not start or not end:
        raise web.HTTPBadRequest(text="start i end wymagane")
    out = []
    for eid, st in list(BRIDGE.states.items()):
        if not eid.startswith("calendar."):
            continue
        try:
            evs = await ha_get("/calendars/" + quote(eid), {"start": start, "end": end})
        except web.HTTPException:
            continue
        name = (st.get("attributes") or {}).get("friendly_name", eid)
        for e in evs or []:
            s = e.get("start", {})
            en = e.get("end", {})
            out.append({"calendar": eid, "name": name, "summary": e.get("summary", ""),
                        "start": s.get("dateTime") or s.get("date"), "end": en.get("dateTime") or en.get("date"),
                        "allDay": "date" in s and "dateTime" not in s})
    out.sort(key=lambda e: e["start"] or "")
    return web.json_response(out)


async def history(request):
    ents = [e for e in request.query.get("entities", "").split(",") if e]
    if not ents:
        return web.json_response([])
    hours = min(int(request.query.get("hours", "24")), 24 * 31)
    start = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() - hours * 3600))
    end = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 60))
    data = await ha_get("/history/period/" + quote(start),
                        {"filter_entity_id": ",".join(ents), "end_time": end, "minimal_response": "", "no_attributes": ""})
    return web.json_response(data)


# ------------------------------------------------------------------ Media: co było oglądane i grane, kto

MEDIA_FILE = os.path.join(DATA, "media.json")
MEDIA_TV = "media_player.tv_salon"      # telewizor (źródło: Xbox: gra / aplikacja)
MEDIA_CAST = "media_player.salon"       # Chromecast / Google TV (tytuły YouTube)
MEDIA_APPS = {"com.google.android.youtube.tv": "YouTube", "com.google.android.youtube.tvkids": "YouTube Kids",
              "com.netflix.ninja": "Netflix", "com.disney.disneyplus": "Disney+", "com.amazon.amazonvideo.livingroom": "Prime Video",
              "com.hbo.hbonow": "HBO Max", "com.wbd.stream": "Max", "tv.twitch.android.app": "Twitch", "com.spotify.tv.android": "Spotify",
              "pl.cda.tv": "CDA", "com.apple.atve.androidtv.appletv": "Apple TV", "com.vod.tvp": "TVP VOD", "pl.tvp.tvpvod": "TVP VOD"}
MEDIA_CACHE = {}


def media_load():
    try:
        with open(MEDIA_FILE, encoding="utf-8") as fh:
            d = json.load(fh)
    except Exception:  # noqa
        d = {}
    if not isinstance(d.get("people"), list):
        d["people"] = ["Hela", "Staś"]
    if not isinstance(d.get("assign"), dict):
        d["assign"] = {}
    return d


def media_save(d):
    tmp = MEDIA_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(d, fh, ensure_ascii=False, indent=1)
    os.replace(tmp, MEDIA_FILE)


def _ts(s):
    from datetime import datetime
    return datetime.fromisoformat(str(s).replace("Z", "+00:00")).timestamp()


def _tv_label(r):
    """(rodzaj, tytuł, opis) albo None gdy telewizor wyłączony.
    Dwa atrybuty telewizora: app_name = aplikacja na ekranie Google TV (pusty, gdy na ekranie jest wejście HDMI),
    source = to, co robi Xbox (gra) - zostaje ustawione także wtedy, gdy na ekranie jest np. Netflix."""
    if r.get("state") in (None, "", "off", "unavailable", "unknown"):
        return None
    at = r.get("attributes") or {}
    pkg = (at.get("app_name") or "").strip()
    src = (at.get("source") or "").strip()
    mt = (at.get("media_title") or "").strip()
    if pkg:
        app = MEDIA_APPS.get(pkg)
        if not app:
            low = pkg.lower()
            if re.match(r"^[a-z]+(\.[a-z0-9_]+){2,}$", pkg):
                if any(x in low for x in ("launcher", "systemui", "settings", "tvrecommendations", "screensaver", "dream")) or low.startswith("com.android."):
                    return ("tvon", "Ekran główny Google TV", "")
                app = pkg.split(".")[-1]
            else:
                app = pkg
        kind = "yt" if app.lower().startswith("youtube") else "app"
        if kind == "app" and mt and mt.lower() != app.lower():
            return (kind, app + ": " + mt, "")
        return (kind, app, "")
    # brak aplikacji na ekranie: wejście HDMI, zwykle Xbox
    if src.startswith("Xbox:"):
        t = re.sub(r"\s*\([^)]*\)\s*$", "", src[5:].strip())
        if not t or t.lower() in ("xbox", "ekran główny", "home", "ekran glowny"):
            return ("tvon", "Xbox - ekran główny", "")
        return ("xbox", t, "")
    return ("tvon", src or "Telewizor", "")


def _cast_label(r):
    if r.get("state") != "playing":
        return None
    a = r.get("attributes") or {}
    title = (a.get("media_title") or "").strip()
    if not title:
        return None
    app = (a.get("app_name") or "").strip()
    chan = (a.get("media_channel") or a.get("media_artist") or "").strip()
    if app and not app.lower().startswith("youtube"):
        return ("app", app + ": " + title, chan)
    return ("yt", title, chan)


def _segs(rows, labeler, now, gap=120):
    out = []
    for i, r in enumerate(rows):
        try:
            # last_updated, nie last_changed: zmiana samego atrybutu (tytul gry) nie zmienia last_changed
            st = _ts(r.get("last_updated") or r["last_changed"])
            en = _ts(rows[i + 1].get("last_updated") or rows[i + 1]["last_changed"]) if i + 1 < len(rows) else now
        except Exception:  # noqa
            continue
        lab = labeler(r)
        if lab is None or en <= st:
            continue
        if out and out[-1]["lab"] == lab and st - out[-1]["en"] <= gap:
            out[-1]["en"] = en
        else:
            out.append({"lab": lab, "st": st, "en": en})
    return out


def _subtract(st, en, cuts):
    parts = [(st, en)]
    for a, b in cuts:
        nxt = []
        for x, y in parts:
            if b <= x or a >= y:
                nxt.append((x, y))
                continue
            if a > x:
                nxt.append((x, a))
            if b < y:
                nxt.append((b, y))
        parts = nxt
    return parts


async def media_report(after, before):
    now = time.time()
    fetch_from = after - 12 * 3600  # żeby sesja trwająca od przed okresem miała stały początek (id)
    iso = lambda t: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))  # noqa
    data = await ha_get("/history/period/" + quote(iso(fetch_from)),
                        {"filter_entity_id": MEDIA_TV + "," + MEDIA_CAST, "end_time": iso(min(before, now) + 60), "significant_changes_only": "0"})
    by = {}
    for rows in data or []:
        if rows:
            by[rows[0].get("entity_id")] = rows
    tv = _segs(by.get(MEDIA_TV, []), _tv_label, now)
    cast = _segs(by.get(MEDIA_CAST, []), _cast_label, now)
    items = []
    for sg in tv:
        k, t, d = sg["lab"]
        if k in ("xbox", "app", "yt"):
            items.append({"kind": k, "title": t, "sub": d, "st": sg["st"], "en": sg["en"], "tvlvl": k != "xbox"})
    cuts = [(c["st"], c["en"]) for c in cast]
    final = []
    for it in items:
        if it["tvlvl"]:  # YouTube / aplikacja na poziomie TV - bez tytułu, odejmij to co ma tytuł z Chromecasta
            for a, b in _subtract(it["st"], it["en"], cuts):
                if b - a >= 60:
                    final.append({**it, "st": a, "en": b, "sub": "bez tytułu"})
        else:
            final.append(it)
    for c in cast:
        k, t, d = c["lab"]
        final.append({"kind": k, "title": t, "sub": d, "st": c["st"], "en": c["en"]})
    # krótkie przeskoki pod minutę odrzucamy, resztę sortujemy
    out = []
    store = media_load()
    for it in sorted(final, key=lambda x: x["st"]):
        st, en = max(it["st"], after), min(it["en"], before)
        if en - st < 60:
            continue
        sid = "%s:%d" % (it["kind"], int(it["st"]))
        out.append({"id": sid, "kind": it["kind"], "title": it["title"], "sub": it["sub"], "start": int(st), "end": int(en),
                    "dur": int(en - st), "live": it["en"] >= now - 90 and en >= now - 90, "who": store["assign"].get(sid, [])})
    tv_on = []
    for sg in tv:
        a, b = max(sg["st"], after), min(sg["en"], before)
        if b > a:
            if tv_on and a - tv_on[-1][1] <= 120:
                tv_on[-1][1] = int(b)
            else:
                tv_on.append([int(a), int(b)])
    return {"after": after, "before": before, "now": int(now), "sessions": out, "tv": tv_on, "people": store["people"]}


async def media_api(request):
    try:
        after = int(float(request.query.get("after", "0")))
        before = int(float(request.query.get("before", "0"))) or int(time.time())
    except ValueError:
        raise web.HTTPBadRequest(text="after/before")
    if not after or before <= after or before - after > 15 * 86400:
        raise web.HTTPBadRequest(text="zakres")
    key = (after // 60, before // 60)
    hit = MEDIA_CACHE.get(key)
    if hit and time.time() - hit[0] < 20:
        out = dict(hit[1])
        st = media_load()
        out["people"] = st["people"]
        out["sessions"] = [{**s, "who": st["assign"].get(s["id"], [])} for s in out["sessions"]]
        return web.json_response(out)
    try:
        out = await media_report(after, before)
    except web.HTTPException:
        raise
    except Exception as e:  # noqa
        LOG.info("Raport mediów: %s", e)
        return web.json_response({"error": str(e) or "Brak danych z Home Assistant"})
    MEDIA_CACHE.clear()
    MEDIA_CACHE[key] = (time.time(), out)
    return web.json_response(out)


async def media_people(request):
    try:
        data = await request.json()
    except Exception:  # noqa
        raise web.HTTPBadRequest(text="Niepoprawny JSON")
    ppl = []
    for n in (data.get("people") or [])[:12]:
        n = re.sub(r"\s+", " ", str(n)).strip()[:24]
        if n and n not in ppl:
            ppl.append(n)
    st = media_load()
    st["people"] = ppl
    for sid in list(st["assign"]):  # usunięta osoba znika też z przypisań
        st["assign"][sid] = [w for w in st["assign"][sid] if w in ppl]
        if not st["assign"][sid]:
            del st["assign"][sid]
    media_save(st)
    return web.json_response({"ok": True, "people": ppl})


async def media_assign(request):
    try:
        data = await request.json()
    except Exception:  # noqa
        raise web.HTTPBadRequest(text="Niepoprawny JSON")
    ids = data.get("ids") if isinstance(data.get("ids"), list) else [data.get("id")]
    st = media_load()
    who = [w for w in (data.get("who") or []) if w in st["people"]]
    for sid in ids:
        if not isinstance(sid, str) or not re.match(r"^[a-z]+:\d+$", sid):
            continue
        if who:
            st["assign"][sid] = who
        else:
            st["assign"].pop(sid, None)
    media_save(st)
    return web.json_response({"ok": True})


def family_target(domain, data):
    """Rodzina może zmieniać cel ogrzewania i głośność komunikatów (input_number) oraz program pralki
    i tryby odkurzacza (select). Nic więcej z helperów."""
    eid = data.get("entity_id")
    if domain == "select":
        return isinstance(eid, str) and bool(re.match(r"^select\.(pralka_|.*pralka.*program|saros_|.*odkurzacz)", eid))
    if domain == "input_datetime":  # godziny harmonogramu choinki
        return isinstance(eid, str) and eid.startswith("input_datetime.choinka_")
    if domain == "input_number" and eid == "input_number.garaz_czas_bez_ruchu":
        return True
    if domain != "input_number":
        return False
    eid = data.get("entity_id")
    if eid == "input_number.glosnosc_glosnika":  # głośność komunikatów na głośniku - z każdego ekranu
        return True
    target = (load_settings().get("map") or {}).get("heat_target")
    if target:
        return eid == target
    return isinstance(eid, str) and eid.startswith("input_number.") and ("co_cel" in eid or "temperatura_cel" in eid)


# ------------------------------------------------------------------ Music Assistant (Apple Music i inne źródła)
MA_ENTRY_SERVICES = {"search", "get_library"}
_MA = {"entry": None, "at": 0}


async def ma_entry():
    """config_entry_id Music Assistant (potrzebny do wyszukiwania i biblioteki), pamiętany 10 min."""
    if _MA["entry"] and time.time() - _MA["at"] < 600:
        return _MA["entry"]
    res = await BRIDGE.call({"type": "config_entries/get", "domain": "music_assistant"})
    entries = [e for e in (res.get("result") or []) if e.get("state") == "loaded"]
    _MA["entry"] = entries[0]["entry_id"] if entries else None
    _MA["at"] = time.time()
    return _MA["entry"]


MA_IMG = re.compile(r"^(http://[A-Za-z0-9.\-]+:8095/imageproxy[/?]|https://[A-Za-z0-9\-]+\.mzstatic\.com/)")


async def ma_image(request):
    """Okładki z Music Assistant przychodzą jako http://<ip>:8095/... - strona HA jest na https, więc podajemy je stąd."""
    u = request.query.get("u", "")
    if not MA_IMG.match(u):
        raise web.HTTPBadRequest(text="Niedozwolony adres")
    try:
        async with ClientSession(timeout=ClientTimeout(total=15)) as s:
            async with s.get(u) as r:
                if r.status != 200:
                    raise web.HTTPNotFound()
                ct = r.headers.get("Content-Type", "image/jpeg")
                if not ct.startswith("image/"):
                    raise web.HTTPNotFound()
                body = await r.content.read(4 * 1024 * 1024 + 1)
                if len(body) > 4 * 1024 * 1024:
                    raise web.HTTPRequestEntityTooLarge(max_size=4 * 1024 * 1024, actual_size=len(body))
    except (asyncio.TimeoutError, OSError):
        raise web.HTTPNotFound()
    return web.Response(body=body, content_type=ct.split(";")[0], headers={"Cache-Control": "max-age=86400"})


# ------------------------------------------------------------------ Sendspin: ten ekran jako głośnik Music Assistant
# Strona panelu jest na https (ingress), a Sendspin w MA słucha na ws://...:8927 - przeglądarka nie połączy się
# z http z https, więc łączymy się przez serwer panelu. Dodatek MA ma sieć hosta, z dodatku widać go pod 172.30.32.1.
SENDSPIN_DEFAULT = "ws://172.30.32.1:8927/sendspin"


# ------------------------------------------------------------------ Bluetooth tabletu (Automate odpytuje co kilka sekund)
# GET http://<HA>:8099/bt?panel=Tablet -> "samsung" (łącz głośnik), "tablet" (rozłącz), "idle" (nic nie gra - nic nie rób).
# Osobny port bez logowania, tylko ta jedna odpowiedź - bez danych domu.
BT_PORT = 8099
BT_VALUES = ("samsung", "tablet")


def bt_choice(panel):
    return ((load_settings().get("bt") or {}).get(panel) or "samsung")


async def bt_status(request):
    panel = request.query.get("panel", "Tablet")[:40]
    name = "Panel - " + panel
    st = next((s for s in BRIDGE.states.values() if s.get("entity_id", "").startswith("media_player.")
               and (s.get("attributes") or {}).get("friendly_name") == name), None)
    playing = bool(st and st.get("state") in ("playing", "buffering"))
    return web.Response(text=bt_choice(panel) if playing else "idle", content_type="text/plain")


async def start_bt_server(app):
    bt = web.Application()
    bt.router.add_get("/bt", bt_status)
    runner = web.AppRunner(bt, access_log=None)
    await runner.setup()
    try:
        await web.TCPSite(runner, "0.0.0.0", BT_PORT).start()
        app["bt_runner"] = runner
    except OSError as e:
        LOG.warning("Port %s: %s", BT_PORT, e)


# ------------------------------------------------------------------ modele wykrywania dla Frigate (admin)
# Pliki leżą w gałęzi frigate-models repozytorium dodatku; serwer pobiera je do /media/frigate-models,
# skąd czyta je Frigate (/media jest w obu dodatkach). Tylko znane pliki i tylko ze zgodną sumą SHA-256.
FRIGATE_MODELS = {
    "yolov9-s-320.onnx": "853713316cc4b51337bedc8bd7054dd0416d8a3cae78d49aa169dce20641ad67",
    "yolov9-t-320.onnx": "614ab4e6c4fa6230215e6685a332d9c12824652e442a00391f6359eeb1d7eda8",
}
MODEL_URL = "https://raw.githubusercontent.com/adamskomra-create/ha-dom3d/frigate-models/"
MODEL_DIR = "/media/frigate-models"


async def install_model(name):
    import hashlib
    want = FRIGATE_MODELS.get(name)
    if not want:
        raise RuntimeError("Nieznany model")
    os.makedirs(MODEL_DIR, exist_ok=True)
    dst = os.path.join(MODEL_DIR, name)
    if os.path.exists(dst):
        with open(dst, "rb") as f:
            if hashlib.sha256(f.read()).hexdigest() == want:
                return {"path": dst, "size": os.path.getsize(dst), "fresh": False}
    h = hashlib.sha256()
    tmp = dst + ".part"
    async with ClientSession(timeout=ClientTimeout(total=300)) as s:
        async with s.get(MODEL_URL + name) as r:
            if r.status != 200:
                raise RuntimeError("Pobieranie modelu: HTTP %s" % r.status)
            with open(tmp, "wb") as f:
                async for chunk in r.content.iter_chunked(1 << 16):
                    h.update(chunk)
                    f.write(chunk)
    if h.hexdigest() != want:
        os.remove(tmp)
        raise RuntimeError("Zła suma kontrolna modelu")
    os.replace(tmp, dst)
    return {"path": dst, "size": os.path.getsize(dst), "fresh": True}


# ------------------------------------------------------------------ pies w salonie (Frigate): raport nocy i obrót kamery
# Dane prosto z API Frigate w sieci dodatków (bez MQTT): zdarzenia psa/kota, ich oś czasu (ruch / bez ruchu),
# aktywność ruchu w kadrze i osoby. Obrót kamery przez websocket Frigate (temat <kamera>/ptz).
PET_LABELS = ("dog", "cat")
PTZ_CMDS = {"MOVE_LEFT", "MOVE_RIGHT", "MOVE_UP", "MOVE_DOWN", "ZOOM_IN", "ZOOM_OUT", "STOP"}
PET_CACHE = {}
PTZ_STOP = {}


def frigate_url():
    return (load_settings().get("frigate_url") or "http://ccab4aaf-frigate:5000").rstrip("/")


def pet_cfg():
    st = load_settings()
    return {"cam": st.get("pet_camera") or "salon", "name": st.get("pet_name") or "Fika"}


async def frigate_get(path, timeout=20):
    async with ClientSession(timeout=ClientTimeout(total=timeout)) as s:
        async with s.get(frigate_url() + path) as r:
            if r.status != 200:
                raise RuntimeError("Frigate %s" % r.status)
            return await r.json(content_type=None)


def _merge(segs, gap):
    out = []
    for a, b in sorted(segs):
        if out and a - out[-1][1] <= gap:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return out


async def pet_report(after, before):
    cfg = pet_cfg()
    cam = cfg["cam"]
    now = time.time()
    before = min(before, now)
    evs = await frigate_get("/api/events?cameras=%s&labels=%s&after=%d&before=%d&limit=300" % (
        quote(cam), ",".join(PET_LABELS + ("person",)), after - 6 * 3600, before), 30)
    evs = [e for e in evs if (e.get("end_time") or now) >= after and e.get("start_time", 0) <= before]
    pets, people = [], []
    for e in evs:
        st, en = e.get("start_time") or after, e.get("end_time") or now
        item = {"id": e.get("id"), "label": e.get("label"), "start": st, "end": e.get("end_time"),
                "snap": bool(e.get("has_snapshot")), "clip": bool(e.get("has_clip")), "score": (e.get("data") or {}).get("top_score")}
        if e.get("label") == "person":
            people.append(item)
            continue
        # oś czasu obiektu: visible/active = rusza się, stationary = leży, gone = zniknął
        try:
            tl = await frigate_get("/api/timeline?source_id=%s&limit=500" % quote(e["id"]), 15)
        except Exception:  # noqa
            tl = []
        segs, cur = [], st
        moving = True
        for t in sorted(tl, key=lambda x: x.get("timestamp") or 0):
            ts, kind = t.get("timestamp") or st, t.get("class_type")
            if kind in ("visible", "active") and not moving:
                moving, cur = True, ts
            elif kind in ("stationary", "gone") and moving:
                moving = False
                segs.append([cur, ts])
        if moving:
            segs.append([cur, en])
        item["segs"] = [[max(a, after), min(b, before)] for a, b in segs if b > after and a < before and b - a >= 3]
        pets.append(item)
    # ruch w kadrze co 5 minut (0-100), też gdy model psa nie rozpozna
    try:
        mot = await frigate_get("/api/review/activity/motion?cameras=%s&after=%d&before=%d&scale=300" % (quote(cam), after, before), 30)
    except Exception:  # noqa
        mot = []
    motion = [[int(m.get("start_time") or 0), round(float(m.get("motion") or 0), 1)] for m in mot if m.get("start_time")]
    # przebudzenia = okresy ruchu psa (przerwy < 3 min łączone), liczone gdy przed nimi był co najmniej 10 min spokój
    # ruch od początku okresu bez 10 min spokoju przed nim to jeszcze wieczór, nie przebudzenie
    bouts = _merge([sg for p in pets for sg in p["segs"]], 180)
    wakes, prev_end, rests, evening = [], after, [], None
    for a, b in bouts:
        rest = a - prev_end
        rests.append(rest)
        if rest >= 600:
            ev = next((p for p in pets if p["snap"] and any(x <= b and y >= a for x, y in p["segs"])), None)
            wakes.append({"start": a, "end": b, "ev": ev and ev["id"], "label": ev and ev["label"], "clip": bool(ev and ev["clip"])})
        elif wakes:
            wakes[-1]["end"] = b
        else:
            evening = [evening[0] if evening else a, b]
        prev_end = b
    rests.append(before - prev_end)
    active = sum(b - a for a, b in bouts)
    seen = [p for p in pets if p["start"] <= before]
    last = max(seen, key=lambda p: p["end"] or now) if seen else None
    state = "brak"
    if last and not last["end"]:
        state = "rusza się" if last["segs"] and last["segs"][-1][1] >= before - 30 else "odpoczywa"
    return {"cam": cam, "name": cfg["name"], "after": after, "before": before, "state": state,
            "wakes": wakes, "active_s": int(active), "longest_rest_s": int(max(rests) if rests else 0),
            "first": bouts[0][0] if bouts else None, "last": bouts[-1][1] if bouts else None,
            "seen": len(pets), "people": [{"start": p["start"], "end": p["end"], "id": p["id"], "snap": p["snap"], "clip": p["clip"]} for p in people],
            "motion": motion, "segs": bouts, "evening": evening}


async def pet_api(request):
    try:
        after = int(float(request.query.get("after", "0")))
        before = int(float(request.query.get("before", "0"))) or int(time.time())
    except ValueError:
        raise web.HTTPBadRequest(text="after/before")
    if not after or before - after > 3 * 86400 or before <= after:
        raise web.HTTPBadRequest(text="zakres")
    key = (after // 60, before // 60)
    hit = PET_CACHE.get(key)
    if hit and time.time() - hit[0] < 60:
        return web.json_response(hit[1])
    try:
        out = await pet_report(after, before)
    except Exception as e:  # noqa
        LOG.info("Raport psa: %s", e)
        return web.json_response({"error": str(e) or "Frigate niedostępny"})
    PET_CACHE.clear()
    PET_CACHE[key] = (time.time(), out)
    return web.json_response(out)


async def pet_ptz_info(request):
    cam = pet_cfg()["cam"]
    try:
        info = await frigate_get("/api/%s/ptz/info" % quote(cam), 10)
    except Exception:  # noqa
        info = {}
    return web.json_response({"cam": cam, "features": info.get("features") or [], "presets": info.get("presets") or []})


PTZ_WS = {"sess": None, "ws": None, "lock": None}


async def ptz_send(cam, cmd):
    """Jedno stałe połączenie z websocketem Frigate - bez zestawiania połączenia przy każdym ruchu."""
    if PTZ_WS["lock"] is None:
        PTZ_WS["lock"] = asyncio.Lock()
    msg = json.dumps({"topic": "%s/ptz" % cam, "payload": cmd, "retain": False})
    async with PTZ_WS["lock"]:
        for attempt in (1, 2):
            ws = PTZ_WS["ws"]
            if ws is None or ws.closed:
                if PTZ_WS["sess"] is None or PTZ_WS["sess"].closed:
                    PTZ_WS["sess"] = ClientSession(timeout=ClientTimeout(total=None, sock_connect=5))
                url = frigate_url().replace("http://", "ws://").replace("https://", "wss://") + "/ws"
                ws = PTZ_WS["ws"] = await PTZ_WS["sess"].ws_connect(url, heartbeat=30)
            try:
                await ws.send_str(msg)
                return
            except Exception:  # noqa
                PTZ_WS["ws"] = None
                if attempt == 2:
                    raise


async def ptz_nudge(cam, cmd, ms, token):
    """Krótki krok: ruch i STOP po ms milisekundach liczonych tutaj, a nie w telefonie (bez opóźnień sieci)."""
    await asyncio.sleep(ms / 1000)
    if PTZ_STOP.get(cam) == token:
        PTZ_STOP[cam] = None
        try:
            await ptz_send(cam, "STOP")
        except Exception:  # noqa
            pass


async def ptz_failsafe(cam, token):
    await asyncio.sleep(4)
    if PTZ_STOP.get(cam) == token:
        try:
            await ptz_send(cam, "STOP")
        except Exception:  # noqa
            pass


SPK_DIAG = {}


async def spk_diag(request):
    if not viewer(request)["admin"]:
        raise web.HTTPForbidden(text="Tylko administrator")
    return web.json_response(SPK_DIAG)


async def sendspin_proxy(request):
    target = load_settings().get("sendspin_url") or SENDSPIN_DEFAULT
    ws = web.WebSocketResponse(max_msg_size=0)
    await ws.prepare(request)
    try:
        async with ClientSession() as s:
            async with s.ws_connect(target, max_msg_size=0, timeout=10) as up:
                async def to_ma():
                    async for msg in ws:
                        if msg.type == WSMsgType.TEXT:
                            await up.send_str(msg.data)
                        elif msg.type == WSMsgType.BINARY:
                            await up.send_bytes(msg.data)
                        else:
                            break
                    await up.close()

                async def to_panel():
                    async for msg in up:
                        if msg.type == WSMsgType.TEXT:
                            await ws.send_str(msg.data)
                        elif msg.type == WSMsgType.BINARY:
                            await ws.send_bytes(msg.data)
                        else:
                            break
                    await ws.close()

                await asyncio.gather(to_ma(), to_panel(), return_exceptions=True)
    except Exception as e:  # noqa
        LOG.warning("Sendspin (%s): %s", target, e)
    finally:
        if not ws.closed:
            await ws.close()
    return ws


async def ws_handler(request):
    who = viewer(request)
    ws = web.WebSocketResponse(heartbeat=30, max_msg_size=0)
    await ws.prepare(request)
    BRIDGE.clients[ws] = who
    await ws.send_json({"type": "hello", "ha": BRIDGE.connected, "version": VERSION, "me": who, "slug": request.app.get("slug", "")})
    await ws.send_json({"type": "settings", "settings": load_settings()})
    if BRIDGE.states:
        await ws.send_json({"type": "states", "states": list(BRIDGE.states.values())})
    if BRIDGE.registry:
        await ws.send_json({"type": "registry", **BRIDGE.registry})
    try:
        async for msg in ws:
            if msg.type != WSMsgType.TEXT:
                continue
            try:
                m = json.loads(msg.data)
            except ValueError:
                continue
            mid = m.get("id")
            if m.get("type") == "call":
                domain, service = m.get("domain", ""), m.get("service", "")
                if not who["admin"] and domain not in FAMILY_DOMAINS and not family_target(domain, m.get("data") or {}):
                    await ws.send_json({"type": "result", "id": mid, "success": False,
                                        "error": {"message": "Ta akcja jest tylko dla administratora"}})
                    continue
                data = dict(m.get("data") or {})
                msg = {"type": "call_service", "domain": domain, "service": service, "service_data": data}
                if domain == "music_assistant" and service in MA_ENTRY_SERVICES and not data.get("config_entry_id"):
                    entry = await ma_entry()
                    if entry:
                        data["config_entry_id"] = entry
                if m.get("ret"):
                    msg["return_response"] = True
                res = await BRIDGE.call(msg, timeout=30 if m.get("ret") else 20)
                out = {"type": "result", "id": mid, "success": res.get("success"), "error": res.get("error")}
                if m.get("ret"):
                    out["response"] = (res.get("result") or {}).get("response")
                await ws.send_json(out)
            elif m.get("type") == "bt" and m.get("val") in BT_VALUES and isinstance(m.get("panel"), str):
                cur = load_settings()
                cur["bt"] = {**(cur.get("bt") or {}), m["panel"][:40]: m["val"]}
                save_settings(cur)
                await BRIDGE.broadcast({"type": "settings", "settings": cur})
            elif m.get("type") == "fmodel":
                if not who["admin"]:
                    continue
                try:
                    res = await install_model(str(m.get("name") or ""))
                    await ws.send_json({"type": "result", "id": mid, "success": True, "response": res})
                except Exception as e:  # noqa
                    await ws.send_json({"type": "result", "id": mid, "success": False, "error": {"message": str(e)}})
            elif m.get("type") == "ptz":
                cam, cmd = pet_cfg()["cam"], str(m.get("cmd") or "")
                if cmd not in PTZ_CMDS and not re.match(r"^preset_[\w\- ]{1,40}$", cmd):
                    continue
                try:
                    await ptz_send(cam, cmd)
                    token = time.time()
                    PTZ_STOP[cam] = token if cmd.startswith(("MOVE_", "ZOOM_")) else None
                    ms = m.get("ms")
                    if PTZ_STOP[cam] and isinstance(ms, (int, float)) and 60 <= ms <= 2000:
                        asyncio.create_task(ptz_nudge(cam, cmd, ms, token))
                    elif PTZ_STOP[cam]:
                        asyncio.create_task(ptz_failsafe(cam, token))
                    ok, err = True, None
                except Exception as e:  # noqa
                    ok, err = False, {"message": "Kamera nie odpowiada: %s" % (e or "błąd")}
                if mid is not None:
                    await ws.send_json({"type": "result", "id": mid, "success": ok, "error": err})
            elif m.get("type") == "spk" and isinstance(m.get("st"), dict):
                SPK_DIAG[who.get("name") or "?"] = {**m["st"], "at": time.strftime("%H:%M:%S")}
            elif m.get("type") == "registry":
                await BRIDGE.load_registry()
                await ws.send_json({"type": "registry", **BRIDGE.registry})
    finally:
        BRIDGE.clients.pop(ws, None)
    return ws


@web.middleware
async def no_cache(request, handler):
    resp = await handler(request)
    if request.path.endswith((".js", ".css", ".html")) or request.path == "/":
        resp.headers["Cache-Control"] = "no-cache"
    return resp


async def addon_slug():
    """Slug tego dodatku (do karty pulpitu)."""
    if os.environ.get("DOM_SLUG"):
        return os.environ["DOM_SLUG"]
    if TOKEN:
        try:
            async with ClientSession(timeout=ClientTimeout(total=10)) as s:
                async with s.get("http://supervisor/addons/self/info", headers={"Authorization": "Bearer " + TOKEN}) as r:
                    if r.status == 200:
                        return (await r.json())["data"]["slug"]
        except Exception as e:  # noqa
            LOG.warning("Nie mogę odczytać slug dodatku: %s", e)
    host = os.environ.get("HOSTNAME", "")
    return host.replace("-", "_") if host else "local_dom_panel"


def publish_card(slug):
    """Kopiuje kartę pulpitu do /config/www/dom-panel/ (adres /local/dom-panel/dom-panel-card.js)."""
    root = os.environ.get("DOM_PUBLISH")
    if not root:
        for cfg in ("/homeassistant", "/config"):
            if os.path.isfile(os.path.join(cfg, "configuration.yaml")):
                root = os.path.join(cfg, "www")
                break
    if not root:
        LOG.warning("Brak katalogu konfiguracji HA - karta pulpitu nie zostanie opublikowana")
        return None
    dst = os.path.join(root, "dom-panel")
    os.makedirs(dst, exist_ok=True)
    for name in ("dom-panel-card.js", "start.html", "dom-fullscreen.js", "podlogowka.html"):
        with open(os.path.join(HERE, "card", name), encoding="utf-8") as fh:
            txt = fh.read().replace("__DOM_SLUG__", slug).replace("__DOM_VERSION__", VERSION)
        with open(os.path.join(dst, name), "w", encoding="utf-8") as fh:
            fh.write(txt)
    LOG.info("Karta pulpitu: /local/dom-panel/dom-panel-card.js (dodatek %s)", slug)
    return "/local/dom-panel/dom-panel-card.js?v=" + VERSION


def _bump_iframes(node):
    """Dopisuje ?v=<wersja> do kart „Strona internetowa” z panelem Dom (HA trzyma /local/ w pamięci przeglądarki)."""
    changed = False
    if isinstance(node, dict):
        url = node.get("url")
        if node.get("type") == "iframe" and isinstance(url, str) and url.startswith("/local/dom-panel/start.html"):
            base, _, q = url.partition("?")
            parts = [p for p in q.split("&") if p and not p.startswith("v=")] + ["v=" + VERSION]
            new = base + "?" + "&".join(parts)
            if new != url:
                node["url"] = new
                changed = True
        for v in node.values():
            changed = _bump_iframes(v) or changed
    elif isinstance(node, list):
        for v in node:
            changed = _bump_iframes(v) or changed
    return changed


async def ensure_fullscreen_resource():
    """Zasób Lovelace z przyciskiem pełnego ekranu dla wszystkich pulpitów (z numerem wersji w adresie)."""
    url = "/local/dom-panel/dom-fullscreen.js?v=" + VERSION
    res = await BRIDGE.call({"type": "lovelace/resources"})
    if not res.get("success"):
        LOG.warning("Zasoby Lovelace: %s", (res.get("error") or {}).get("message"))
        return
    mine = [r for r in res.get("result") or [] if str(r.get("url", "")).split("?")[0] == "/local/dom-panel/dom-fullscreen.js"]
    if not mine:
        out = await BRIDGE.call({"type": "lovelace/resources/create", "res_type": "module", "url": url})
    elif mine[0].get("url") != url:
        out = await BRIDGE.call({"type": "lovelace/resources/update", "resource_id": mine[0]["id"], "res_type": "module", "url": url})
    else:
        return
    LOG.info("Pełny ekran we wszystkich pulpitach: %s (%s)", url, "ok" if out.get("success") else (out.get("error") or {}).get("message"))


async def bump_dashboards():
    """Po aktualizacji dodatku: nowy adres strony startowej w pulpitach, żeby tablety nie brały starej z pamięci."""
    for _ in range(90):
        if BRIDGE.connected:
            break
        await asyncio.sleep(2)
    await asyncio.sleep(3)
    try:
        await ensure_fullscreen_resource()
    except Exception as err:  # noqa
        LOG.warning("Zasób pełnego ekranu: %s", err)
    res = await BRIDGE.call({"type": "lovelace/dashboards/list"})
    if not res.get("success"):
        LOG.warning("Pulpity: %s", (res.get("error") or {}).get("message"))
        return
    for d in res.get("result") or []:
        if d.get("mode") != "storage":
            continue
        up = d.get("url_path")
        cfg = await BRIDGE.call({"type": "lovelace/config", "url_path": up})
        if not cfg.get("success") or not isinstance(cfg.get("result"), dict):
            continue
        conf = cfg["result"]
        if _bump_iframes(conf):
            saved = await BRIDGE.call({"type": "lovelace/config/save", "url_path": up, "config": conf})
            LOG.info("Pulpit %s: adres panelu z wersją %s (%s)", up, VERSION, "ok" if saved.get("success") else (saved.get("error") or {}).get("message"))


def publish_sounds():
    """Dźwięki dla automatyzacji (np. pikanie bramy) do /media/dom-panel-dzwieki - widoczne w HA jako media lokalne."""
    src = os.path.join(HERE, "sounds")
    dst = os.path.join(os.path.dirname(MEDIA.rstrip("/")) or "/media", "dom-panel-dzwieki")
    if not os.path.isdir(src):
        return
    try:
        os.makedirs(dst, exist_ok=True)
        for name in os.listdir(src):
            a = os.path.join(src, name)
            b = os.path.join(dst, name)
            if not os.path.exists(b) or os.path.getsize(b) != os.path.getsize(a):
                shutil.copyfile(a, b)
    except OSError as err:
        LOG.warning("Dźwięki: %s", err)


async def on_start(app):
    try:
        await asyncio.get_running_loop().run_in_executor(None, publish_sounds)
        slug = await addon_slug()
        app["slug"] = slug
        await asyncio.get_running_loop().run_in_executor(None, publish_card, slug)
    except Exception as e:  # noqa
        LOG.warning("Publikacja karty: %s", e)
    app["bridge"] = asyncio.create_task(BRIDGE.run())
    app["events"] = asyncio.create_task(event_watch())
    app["dash"] = asyncio.create_task(bump_dashboards())
    await start_bt_server(app)


async def on_stop(app):
    for k in ("bridge", "events", "dash"):
        t = app.get(k)
        if t:
            t.cancel()


def make_app():
    app = web.Application(middlewares=[no_cache], client_max_size=24 * 1024 * 1024)
    app.router.add_get("/", index)
    app.router.add_get("/api/me", me)
    app.router.add_get("/api/settings", get_settings)
    app.router.add_put("/api/settings", put_settings)
    app.router.add_get("/api/camera/{eid}", camera)
    app.router.add_get("/api/stream/{eid}", stream)
    app.router.add_get("/api/hls/{eid}", hls)
    app.router.add_post("/api/snapshot/{eid}", snapshot)
    app.router.add_post("/api/show/{name}", show_run)
    app.router.add_get("/api/show-audio", show_audio)
    app.router.add_get("/api/shots", shots)
    app.router.add_get("/api/shots/{path:.+}", shot_get)
    app.router.add_delete("/api/shots/{path:.+}", shot_delete)
    app.router.add_get("/api/pet", pet_api)
    app.router.add_get("/api/pet/ptz", pet_ptz_info)
    app.router.add_get("/api/media", media_api)
    app.router.add_post("/api/media/people", media_people)
    app.router.add_post("/api/media/assign", media_assign)
    app.router.add_get("/api/events", events)
    app.router.add_get("/api/events/{id}/{what}", event_file)
    app.router.add_get("/api/calendar", calendar)
    app.router.add_get("/api/forecast", forecast)
    app.router.add_get("/api/history", history)
    app.router.add_get("/api/maimg", ma_image)
    app.router.add_get("/api/sendspin", sendspin_proxy)
    app.router.add_get("/api/spkdiag", spk_diag)
    app.router.add_get("/api/ws", ws_handler)
    app.router.add_static("/", WWW, show_index=False)
    app.on_startup.append(on_start)
    app.on_cleanup.append(on_stop)
    return app


if __name__ == "__main__":
    LOG.info("Dom %s, dane: %s", VERSION, DATA)
    web.run_app(make_app(), host="0.0.0.0", port=PORT, access_log=None)
