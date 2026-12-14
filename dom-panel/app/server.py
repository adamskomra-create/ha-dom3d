"""Dom - prosty panel domu dla rodziny i admina (dodatek Home Assistant).

Ingress (panel w HA) -> ten serwer:
  /                     aplikacja (motywy: Jasny i Kineskop)
  api/me                kto ogląda (admin czy rodzina)
  api/settings          GET ustawienia / PUT (tylko admin)
  api/ws                most websocket do Home Assistant (stany, rejestry, usługi)
  api/camera/<encja>    klatka z kamery (camera_proxy)
  api/calendar          wydarzenia ze wszystkich kalendarzy w zakresie dat
  api/history           historia encji (wykresy)

Dane domu zostają w Home Assistant. Ustawienia panelu: /data/settings.json.
"""
import asyncio
import json
import logging
import os
import time
from urllib.parse import quote

from aiohttp import web, WSMsgType, ClientSession, ClientTimeout

LOG = logging.getLogger("dom")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

VERSION = "0.1.6"
DEV = os.environ.get("DOM_DEV") == "1"
HERE = os.path.dirname(os.path.abspath(__file__))
WWW = os.path.join(HERE, "www")
DATA = os.environ.get("DOM_DATA", os.path.join(HERE, "..", "devdata") if DEV else "/data")
SETTINGS = os.path.join(DATA, "settings.json")
PORT = int(os.environ.get("DOM_PORT", "8098"))
HA_WS = os.environ.get("DOM_HA_WS", "ws://supervisor/core/websocket")
HA_API = os.environ.get("DOM_HA_API", "http://supervisor/core/api")

FAMILY_DOMAINS = {"light", "switch", "cover", "climate", "scene", "script", "button", "input_boolean", "fan", "vacuum"}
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
    cur.update({k: v for k, v in data.items() if k in ("map", "admins", "scenes", "night")})
    cur["saved"] = time.strftime("%Y-%m-%dT%H:%M:%S")
    save_settings(cur)
    await BRIDGE.broadcast({"type": "settings", "settings": cur})
    return web.json_response({"ok": True, "settings": cur})


async def camera(request):
    eid = request.match_info["eid"]
    if not eid.startswith("camera.") or eid not in BRIDGE.states and TOKEN:
        raise web.HTTPNotFound()
    status, ctype, body = await ha_get("/camera_proxy/" + quote(eid), raw=True)
    if status != 200:
        raise web.HTTPBadGateway(text="Kamera niedostępna (%s)" % status)
    return web.Response(body=body, content_type=ctype.split(";")[0], headers={"Cache-Control": "no-store"})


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
    start = time.strftime("%Y-%m-%dT%H:%M:%S%z", time.localtime(time.time() - hours * 3600))
    data = await ha_get("/history/period/" + quote(start),
                        {"filter_entity_id": ",".join(ents), "minimal_response": "", "no_attributes": ""})
    return web.json_response(data)


def family_target(domain, data):
    """Rodzina może zmieniać tylko cel ogrzewania (input_number), nic więcej z helperów."""
    if domain != "input_number":
        return False
    eid = data.get("entity_id")
    target = (load_settings().get("map") or {}).get("heat_target")
    if target:
        return eid == target
    return isinstance(eid, str) and eid.startswith("input_number.") and ("co_cel" in eid or "temperatura_cel" in eid)


async def ws_handler(request):
    who = viewer(request)
    ws = web.WebSocketResponse(heartbeat=30, max_msg_size=0)
    await ws.prepare(request)
    BRIDGE.clients[ws] = who
    await ws.send_json({"type": "hello", "ha": BRIDGE.connected, "version": VERSION, "me": who})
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
                res = await BRIDGE.call({"type": "call_service", "domain": domain, "service": service,
                                         "service_data": m.get("data") or {}})
                await ws.send_json({"type": "result", "id": mid, "success": res.get("success"),
                                    "error": res.get("error")})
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
    for name in ("dom-panel-card.js", "start.html"):
        with open(os.path.join(HERE, "card", name), encoding="utf-8") as fh:
            txt = fh.read().replace("__DOM_SLUG__", slug).replace("__DOM_VERSION__", VERSION)
        with open(os.path.join(dst, name), "w", encoding="utf-8") as fh:
            fh.write(txt)
    LOG.info("Karta pulpitu: /local/dom-panel/dom-panel-card.js (dodatek %s)", slug)
    return "/local/dom-panel/dom-panel-card.js?v=" + VERSION


async def on_start(app):
    try:
        slug = await addon_slug()
        await asyncio.get_running_loop().run_in_executor(None, publish_card, slug)
    except Exception as e:  # noqa
        LOG.warning("Publikacja karty: %s", e)
    app["bridge"] = asyncio.create_task(BRIDGE.run())


async def on_stop(app):
    t = app.get("bridge")
    if t:
        t.cancel()


def make_app():
    app = web.Application(middlewares=[no_cache])
    app.router.add_get("/", index)
    app.router.add_get("/api/me", me)
    app.router.add_get("/api/settings", get_settings)
    app.router.add_put("/api/settings", put_settings)
    app.router.add_get("/api/camera/{eid}", camera)
    app.router.add_get("/api/calendar", calendar)
    app.router.add_get("/api/history", history)
    app.router.add_get("/api/ws", ws_handler)
    app.router.add_static("/", WWW, show_index=False)
    app.on_startup.append(on_start)
    app.on_cleanup.append(on_stop)
    return app


if __name__ == "__main__":
    LOG.info("Dom %s, dane: %s", VERSION, DATA)
    web.run_app(make_app(), host="0.0.0.0", port=PORT, access_log=None)
