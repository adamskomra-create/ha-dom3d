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

VERSION = "0.2.56"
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
    cur.update({k: v for k, v in data.items() if k in ("map", "admins", "scenes", "night", "frigate_instance", "sendspin_url", "spk_users", "bt", "bt_label")})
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
    if not p.startswith(root + os.sep) or not p.lower().endswith((".jpg", ".jpeg")):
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


def _list_shots(limit=150):
    out = []
    if not os.path.isdir(MEDIA):
        return out
    for cam in os.listdir(MEDIA):
        d = os.path.join(MEDIA, cam)
        if not os.path.isdir(d):
            continue
        for f in os.listdir(d):
            if f.lower().endswith((".jpg", ".jpeg")):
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


# ------------------------------------------------------------------ logowanie kamer we Frigate (admin)
# Panel podaje login i hasło kamery, serwer wpisuje je w adresy rtsp:// strumieni go2rtc tej kamery
# (nazwa i nazwa_sub) i zapisuje konfigurację Frigate z restartem. Hasło nie jest logowane ani zapisywane.
STREAM_NAME_RE = re.compile(r"^    ([A-Za-z0-9_\-]+):\s*$")
STREAM_URL_RE = re.compile(r"^(\s+-\s*['\"]?)rtsp://([^@\s/'\"]*@)?([^:/\s'\"]+)")


def frigate_url():
    return (load_settings().get("frigate_url") or "http://ccab4aaf-frigate:5000").rstrip("/")


def go2rtc_walk(text):
    """(indeks linii, nazwa strumienia, dopasowanie rtsp) dla adresów rtsp w go2rtc.streams."""
    in_g = in_s = False
    name = None
    for i, ln in enumerate(text.split("\n")):
        if not ln.strip() or ln.lstrip().startswith("#"):
            continue
        if not ln[0].isspace():
            in_g, in_s = ln.startswith("go2rtc:"), False
            continue
        if not in_g:
            continue
        if re.match(r"^  \S", ln):
            in_s = ln.strip() == "streams:"
            continue
        if not in_s:
            continue
        m = STREAM_NAME_RE.match(ln)
        if m:
            name = m.group(1)
            continue
        m = STREAM_URL_RE.match(ln)
        if m and name:
            yield i, name, m


def cam_group(name):
    return re.sub(r"_(sub|main|hd|sd)$", "", name)


async def frigate_raw():
    async with ClientSession(timeout=ClientTimeout(total=15)) as s:
        async with s.get(frigate_url() + "/api/config/raw") as r:
            t = await r.text()
            if r.status != 200:
                raise RuntimeError("Frigate odpowiedział %s" % r.status)
    try:
        t = json.loads(t)
    except ValueError:
        pass
    return t


async def cam_list():
    text = await frigate_raw()
    out = {}
    for _, name, m in go2rtc_walk(text):
        g = out.setdefault(cam_group(name), {"cam": cam_group(name), "streams": [], "host": m.group(3), "missing": False})
        if name not in g["streams"]:
            g["streams"].append(name)
        if (m.group(2) or "").upper().startswith("LOGIN:HASLO"):
            g["missing"] = True
    return sorted(out.values(), key=lambda g: (not g["missing"], g["cam"]))


async def cam_set_creds(cam, user, pw):
    text = await frigate_raw()
    lines = text.split("\n")
    ui = quote(user, safe="") + ":" + quote(pw, safe="") + "@"
    n = 0
    for i, name, m in list(go2rtc_walk(text)):
        if cam_group(name) != cam:
            continue
        lines[i] = m.group(1) + "rtsp://" + ui + lines[i][len(m.group(1)) + len("rtsp://") + len(m.group(2) or ""):]
        n += 1
    if not n:
        raise RuntimeError("Nie znalazłem strumieni kamery „%s” w go2rtc" % cam)
    async with ClientSession(timeout=ClientTimeout(total=30)) as s:
        async with s.post(frigate_url() + "/api/config/save?save_option=restart", data="\n".join(lines).encode(),
                          headers={"Content-Type": "text/plain", "X-CSRF-TOKEN": "1"}) as r:
            body = await r.text()
            if r.status != 200:
                try:
                    body = json.loads(body).get("message") or body
                except ValueError:
                    pass
                raise RuntimeError(str(body).replace(pw, "***").replace(quote(pw, safe=""), "***")[:300])
    return n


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
            elif m.get("type") in ("camlist", "camcreds"):
                if not who["admin"]:
                    await ws.send_json({"type": "result", "id": mid, "success": False, "error": {"message": "Tylko dla administratora"}})
                    continue
                try:
                    if m["type"] == "camlist":
                        resp = await cam_list()
                    else:
                        cam, user, pw = str(m.get("cam") or ""), str(m.get("user") or ""), str(m.get("pass") or "")
                        if not (cam and user and pw):
                            raise RuntimeError("Podaj login i hasło")
                        resp = {"streams": await cam_set_creds(cam, user, pw)}
                        LOG.info("Frigate: zapisano logowanie kamery %s (%s strumienie), restart", cam, resp["streams"])
                    await ws.send_json({"type": "result", "id": mid, "success": True, "response": resp})
                except Exception as e:  # noqa
                    await ws.send_json({"type": "result", "id": mid, "success": False, "error": {"message": str(e) or "Nie udało się"}})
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
    for name in ("dom-panel-card.js", "start.html", "dom-fullscreen.js"):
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
    app.router.add_get("/api/shots", shots)
    app.router.add_get("/api/shots/{path:.+}", shot_get)
    app.router.add_delete("/api/shots/{path:.+}", shot_delete)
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
