// Cloudflare Worker для Forgely (без карты: только GitHub + бесплатный Worker).
// Архив приходит кусками по ~40 МБ и стримом улетает в GitHub Releases.
// Переменные (Settings → Variables and Secrets):
//   REPO      — "логин/репозиторий" (обычная переменная)
//   GH_TOKEN  — токен GitHub (Secret)

const CORS = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS"};
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {...CORS, "Content-Type": "application/json"}});
const okId = id => /^[a-f0-9]{8}$/.test(id || "");

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, {headers: CORS});
    const u = new URL(req.url);
    const H = {Authorization: "Bearer " + env.GH_TOKEN, "User-Agent": "forgely", Accept: "application/vnd.github+json"};
    const gh = (p, o = {}) => fetch("https://api.github.com/repos/" + env.REPO + p, {...o, headers: {...H, ...(o.headers || {})}});

    // 1) Новый ID задачи
    if (req.method === "POST" && u.pathname === "/init") {
      return json({id: crypto.randomUUID().replace(/-/g, "").slice(0, 8)});
    }

    // 2) Приём одной части архива
    if (req.method === "POST" && u.pathname === "/chunk") {
      const id = u.searchParams.get("id");
      const n = parseInt(u.searchParams.get("n"), 10);
      const len = Number(req.headers.get("content-length"));
      if (!okId(id) || !(n >= 0 && n < 1000)) return json({error: "bad params"}, 400);
      if (!len || !req.body) return json({error: "Пустая часть"}, 400);

      let rel = await gh("/releases/tags/up-" + id);
      if (rel.status === 404) {
        rel = await gh("/releases", {method: "POST", body: JSON.stringify({tag_name: "up-" + id, name: "upload " + id, body: "temp", prerelease: true})});
      }
      if (!rel.ok) return json({error: "GitHub: релиз (" + rel.status + ")"}, 502);
      const r = await rel.json();

      const name = "part-" + String(n).padStart(3, "0");
      const old = (r.assets || []).find(a => a.name === name);
      if (old) await gh("/releases/assets/" + old.id, {method: "DELETE"});

      const {readable, writable} = new FixedLengthStream(len);
      req.body.pipeTo(writable).catch(() => {});
      const up = await fetch("https://uploads.github.com/repos/" + env.REPO + "/releases/" + r.id + "/assets?name=" + name, {
        method: "POST",
        headers: {...H, "Content-Type": "application/octet-stream", "Content-Length": String(len)},
        body: readable
      });
      if (!up.ok) return json({error: "GitHub: загрузка части (" + up.status + ")"}, 502);
      return json({ok: true});
    }

    // 3) Все части загружены — запускаем сборку
    if (req.method === "POST" && u.pathname === "/start") {
      const id = u.searchParams.get("id");
      const n = parseInt(u.searchParams.get("n"), 10);
      if (!okId(id) || !(n > 0)) return json({error: "bad params"}, 400);
      const rel = await gh("/releases/tags/up-" + id);
      if (!rel.ok) return json({error: "Загрузка не найдена"}, 400);
      const r = await rel.json();
      const got = (r.assets || []).filter(a => a.state === "uploaded").length;
      if (got !== n) return json({error: "Загружено частей: " + got + " из " + n}, 400);
      const d = await gh("/actions/workflows/build.yml/dispatches", {method: "POST", body: JSON.stringify({ref: "main", inputs: {id}})});
      if (d.status !== 204) return json({error: "GitHub не запустил сборку (" + d.status + ")"}, 502);
      return json({ok: true});
    }

    // 4) Статус
    if (req.method === "GET" && u.pathname === "/status") {
      const id = u.searchParams.get("id");
      if (!okId(id)) return json({error: "bad id"}, 400);
      for (const [tag, state] of [["job-", "done"], ["fail-", "failed"]]) {
        const r = await gh("/releases/tags/" + tag + id);
        if (r.ok) {
          const j = await r.json();
          return json({state, url: j.assets && j.assets[0] ? j.assets[0].browser_download_url : null});
        }
      }
      return json({state: "pending"});
    }
    return json({error: "not found"}, 404);
  }
};
