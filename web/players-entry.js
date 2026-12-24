"use strict";
(() => {
  const assets = new URL("./", document.currentScript.src);
  const base = assets.pathname.endsWith("/gm/") ? new URL("../",assets) : assets;
  let last = "", revision = 0;
  const link = document.createElement("a");
  link.style.cssText = "position:fixed;right:18px;bottom:18px;z-index:700;background:#215839;color:#fff;padding:10px 15px;border-radius:9px;text-decoration:none;font:600 14px system-ui;box-shadow:0 3px 12px #0002";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  const valid = s => /^[a-f0-9]{32}$/i.test(s || "");
  async function update() {
    const route = location.href;
    if (last === route) return;
    last = route;
    const seq = ++revision;
    link.remove();
    const url = location.hash.startsWith("#/") ? new URL(location.hash.slice(1), base) : new URL(route);
    if (!url.pathname.includes("/instances/terminal")) return;
    const daemonId = url.searchParams.get("daemonId"), uuid = url.searchParams.get("instanceId");
    if (daemonId!=="__DAEMON__"||uuid!=="__INSTANCE__"||!valid(daemonId) || !valid(uuid)) return;
    try {
      const request = async path => (await (await fetch(new URL(path, base), {cache:"no-store",headers:{"X-Requested-With":"XMLHttpRequest"}})).json()).data;
      const auth = await request("api/auth/");
      if (!(auth?.permission >= 10) || !auth.token) return;
      const detail = await request("api/instance?" + new URLSearchParams({daemonId,uuid,token:auth.token}));
      if (revision !== seq || route !== location.href || detail?.config?.type !== "minecraft/bedrock" || detail.instanceUuid !== uuid || detail.config.cwd!=="/srv/bedrock/data" || Number(detail.config.basePort)!==19132) return;
      let language;
      try{language=localStorage.getItem("bedrock-gm-language")}catch{}
      const en=(language||navigator.language||"zh").toLowerCase().startsWith("en");
      const gm = en?new URL("players-en.html",assets):new URL("players.html",assets);
      gm.hash = new URLSearchParams({daemonId,uuid});
      link.href = gm.href;
      link.textContent = en?"Bedrock GM":"GM 管理中心";
      link.title = detail.config.nickname;
      document.body.append(link);
    } catch { if (seq===revision) setTimeout(()=>{if(seq===revision)last=""},10000); }
  }
  addEventListener("hashchange",update);
  addEventListener("popstate",update);
  setInterval(update,900);
  update();
})();
