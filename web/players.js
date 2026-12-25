"use strict";

const $ = (id) => document.getElementById(id);
const common = {
  iron_sword: "铁剑", diamond_sword: "钻石剑", iron_pickaxe: "铁镐",
  diamond_pickaxe: "钻石镐", shield: "盾牌", bow: "弓", arrow: "箭",
  iron_helmet: "铁头盔", iron_chestplate: "铁胸甲", iron_leggings: "铁护腿",
  iron_boots: "铁靴", diamond: "钻石", iron_ingot: "铁锭",
  bread: "面包", torch: "火把", oak_planks: "橡木木板", cobblestone: "圆石",
  golden_apple: "金苹果",
};

let quickTabs = {};

const gamemodeLabels = { survival: "生存模式", creative: "创造模式", adventure: "冒险模式" };
const worldCommands = {
  "time-day": { cmd: "time set day", match: /Set the time to/i, ok: "已将世界时间调为白天。" },
  "time-night": { cmd: "time set night", match: /Set the time to/i, ok: "已将世界时间调为夜晚。" },
  "weather-clear": { cmd: "weather clear", match: /Changing to clear weather/i, ok: "已切换为晴天。" },
  "weather-rain": { cmd: "weather rain", match: /Changing to rainy weather/i, ok: "已切换为下雨。" },
  "keepinv-on": { cmd: "gamerule keepinventory true", match: /keepinventory.*true|Game rule.*updated/i, ok: "已开启死亡不掉落。" },
  "keepinv-off": { cmd: "gamerule keepinventory false", match: /keepinventory.*false|Game rule.*updated/i, ok: "已关闭死亡不掉落。" },
};

const catalog = new Map(Object.entries(common).map(([id, label]) => [id, {id, label, english: "", category: "其他"}]));
let catalogSize = catalog.size;
let visibleItems = 80;
let activeTab = "kits";

const assets = new URL("./", location.href);
const base = assets.pathname.endsWith("/gm/") ? new URL("../",assets) : assets;
let session;
let busy = false;
let playerNames = [];
let refreshTimer;

const normalize = (value) => value.toLowerCase().replace(/^minecraft:/, "").replace(/[_ -]+/g, "");
const cleanCustomId = (value) => value.trim().toLowerCase().replace(/^minecraft:/, "");

function renderQuickGrid() {
  const entries = quickTabs[activeTab] ?? [];
  const cards = entries.map((entry) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "quick-card";
    btn.innerHTML = "";
    const title = document.createElement("strong");
    title.textContent = entry.label;
    const desc = document.createElement("span");
    desc.textContent = entry.desc;
    btn.append(title, desc);
    btn.addEventListener("click", () => deliver(entry.items, entry.label));
    return btn;
  });
  $("quick-grid").replaceChildren(...cards);
  toggleButtons();
}

function renderItems() {
  const rawQuery = $("item-search").value.trim();
  const query = normalize(rawQuery);
  const category = $("item-category").value;
  const matches = [...catalog.values()].filter((item) => {
    if (!query) return category === "常用" ? Object.hasOwn(common, item.id) : !category || item.category === category;
    if (category && category !== "常用" && item.category !== category) return false;
    return [item.id, item.label, item.english].some((value) => normalize(value).includes(query));
  });
  const exact = (item) => query && (normalize(item.id) === query || normalize(item.label) === query);
  matches.sort((a, b) => Number(Boolean(exact(b))) - Number(Boolean(exact(a))) ||
    Number(Object.hasOwn(common, b.id)) - Number(Object.hasOwn(common, a.id)) ||
    a.label.localeCompare(b.label, "zh-Hans"));
  const previous = $("item").value;
  const options = matches.slice(0, visibleItems).map((item) =>
    new Option(item.label + " · " + item.id, item.id));
  $("item").replaceChildren(...options);
  if (options.some((option) => option.value === previous)) $("item").value = previous;

  const customId = cleanCustomId(rawQuery);
  const canCustom = /^[a-z0-9_]{2,48}$/.test(customId) && !catalog.has(customId);
  $("give-custom").hidden = !canCustom;
  if (canCustom) $("give-custom").textContent = "按 ID 发放：" + customId;

  $("item-count").textContent = matches.length
    ? "显示 " + options.length + " / " + matches.length + " 项 · 目录 " + catalogSize + " 项"
    : (canCustom ? "目录中未收录，可直接点击下方按新物品 ID 发放。" : "没有匹配物品，可切换到全部分类。");
  itemDetail();
  $("item-more").hidden = options.length >= matches.length;
  toggleButtons();
}

async function loadCatalog() {
  const response = await fetch(new URL("players-items.json", assets));
  if (!response.ok) throw new Error("完整目录暂未加载，仍可使用常用物品。");
  const payload = await response.json();
  if (!Array.isArray(payload.items) || payload.items.length < 1000) throw new Error("完整目录暂未加载，仍可使用常用物品。");
  const categories = new Set();
  for (const [id, label, english, category] of payload.items) {
    if (!/^[a-z0-9_]+$/.test(id)) continue;
    catalog.set(id, {id, label, english, category});
    categories.add(category);
  }
  searchSupply();
  catalogSize = catalog.size;
  for (const category of categories) $("item-category").add(new Option(category, category));
  renderItems();
}

const status = (text) => { $("status").textContent = text; };
const safeName = (name) => typeof name === "string" &&
  /^[\p{L}\p{N}_. -]{1,32}$/u.test(name) && name.trim() === name;

async function api(path, body) {
  const response = await fetch(new URL(path, base), {
    cache: "no-store",
    method: body === undefined ? "GET" : "POST",
    headers: {"Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest"},
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("面板请求失败，请重新打开页面登录。");
  const result = await response.json();
  if (result.status && result.status !== 200) throw new Error("面板拒绝了请求，请检查登录或实例状态。");
  return result.data;
}

async function connect(token, endpoint=session) {
  const query = new URLSearchParams({token, daemonId: endpoint.daemon, uuid: endpoint.instance});
  const stream = await api("api/protected_instance/stream_channel?" + query, {});
  const normPrefix = (p) => (!p || p === "/") ? "/" : (p.endsWith("/") ? p : p + "/");
  if (!stream?.password || stream.addr !== location.host || normPrefix(stream.prefix) !== normPrefix(base.pathname)) {
    throw new Error("此实例的控制台连接不可用。");
  }
  const url = new URL("socket.io/?EIO=4&transport=websocket", base);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  const socket = new WebSocket(url);
  const send = (name, data) => socket.send("42" + JSON.stringify([name, {data}]));
  let pending;
  let ready = false;
  const close = () => socket.close();
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { close(); reject(new Error("连接控制台超时。")); }, 12000);
    const fail = () => {
      clearTimeout(timeout);
      if (pending) pending.finish(new Error("控制台连接中断。"));
      if (!ready) reject(new Error("控制台无法连接。"));
    };
    socket.onerror = fail;
    socket.onclose = fail;
    socket.onmessage = ({data}) => {
      if (data.startsWith("0")) socket.send("40");
      else if (data === "2") socket.send("3");
      else if (data.startsWith("40")) send("stream/auth", {password: stream.password});
      else if (data.startsWith("42")) {
        let event;
        try { event = JSON.parse(data.slice(2)); } catch { return; }
        const [name, payload] = event;
        if (name === "stream/auth") {
          if (payload?.data === true) {
            ready = true;
            clearTimeout(timeout);
            resolve();
          } else {
            close();
            fail();
          }
        }
        if (name === "instance/stdout" && pending && typeof payload?.data?.text === "string") {
          pending.consume(payload.data.text);
        }
      }
    };
  });
  // The panel acknowledges the browser before its internal daemon attachment finishes.
  await new Promise((resolve) => setTimeout(resolve, 1500));
  return {
    close,
    command(command, parse, waitMs=9000) {
      if (socket.readyState !== WebSocket.OPEN) return Promise.reject(new Error("控制台已断开。"));
      return new Promise((resolve, reject) => {
        let output = "";
        const timeout = setTimeout(() => finish(new Error("没有收到服务器回执，请先核对游戏内状态。")), waitMs);
        function finish(error, value) {
          clearTimeout(timeout);
          pending = undefined;
          if (error) reject(error);
          else resolve(value);
        }
        pending = {
          finish,
          consume(text) {
            output = (output + text).slice(-131072);
            const result = parse(output.replace(/\x1b\[[0-?]*[ -/]*[@-~]|§./g, ""));
            if (result instanceof Error) finish(result);
            else if (result !== undefined) finish(null, result);
          },
        };
        send("stream/input", {command});
      });
    },
  };
}

function parseList(output) {
  output = output.replace(/^\[[^\]\n]+ INFO\]\s?/gm, "");
  const match = output.match(/There are (\d+)\/(\d+) players online:[ \t]*([^\r\n]*)(?:\r?\n([^\r\n]*))?/i);
  if (!match) return;
  const [online, capacity] = [Number(match[1]), Number(match[2])];
  const names = (match[3].trim() || match[4]?.trim() || "").split(",").map((name) => name.trim()).filter(safeName);
  if (names.length >= online) return {online, capacity, names: names.slice(0, online)};
}

function showPlayers({online, capacity, names}) {
  playerNames = names;
  $("count").textContent = online + " / " + capacity;
  for (const selectId of ["recipient"]) {
    const select = $(selectId);
    const previous = select.value;
    select.replaceChildren(...names.map((name) => new Option(name, name)));
    if (names.includes(previous)) select.value = previous;
  }
  renderFriends();
  const rows = names.length ? names : ["当前没有玩家在线"];
  $("players").replaceChildren(...rows.map((name) => {
    const row = document.createElement("li");
    row.textContent = name;
    return row;
  }));
}

function toggleButtons() {
  showSupply();
  const hasPlayers = playerNames.length > 0;
  $("refresh").disabled = busy;
  for(const id of ["loc-kind","loc-filter","loc-key","fresh","ench","level"])$(id).disabled=busy||!guide;
  $("loc-run").disabled=busy||!hasPlayers||!guide||!($("loc-kind").value==="poi"?$("loc-filter").value.trim():$("loc-key").value);
  $("apply-ench").disabled=busy||!hasPlayers||!guide;
  $("give").disabled = busy || !hasPlayers || !$("item").value;
  $("give-custom").disabled = busy || !hasPlayers;
  document.querySelectorAll(".quick-card, .player-action").forEach((btn) => {
    btn.disabled = busy || !hasPlayers;
  });
  for (const id of ["tp-btn","tp-bring","tp-all","tp-target"]) $(id).disabled = busy || playerNames.length < 2;
  $("tp-go").disabled = busy || !hasPlayers;
  for(const btn of document.querySelectorAll("[data-challenge]")) btn.disabled=busy || !session?.token;
  for(const btn of document.querySelectorAll(".tp-return")) btn.disabled=busy || !hasPlayers;
  $("recipient").disabled = busy || !hasPlayers;
  document.querySelectorAll(".world-action").forEach((btn) => {
    btn.disabled = busy || !session?.token;
  });
  enableLocations();
}

async function withConsole(action, quiet = false, onError = null) {
  if (busy || !session?.token) return;
  busy = true;
  toggleButtons();
  let channel;
  try {
    const detail = await checkInstance(session.token);
    if (detail.config.nickname !== session.label) throw new Error("实例名称已变更，请重新打开。");
    channel = await connect(session.token);
    await action(channel);
  } catch (error) {
    showPlayers({online: "—", capacity: "—", names: []});
    $("players").firstChild.textContent = "在线名单暂不可用";
    status(error.message);
    onError?.(error);
  } finally {
    channel?.close();
    busy = false;
    toggleButtons();
  }
}

function refresh(quiet = false) {
  return withConsole(async (channel) => {
    showPlayers(await channel.command("list", parseList));
    if (!quiet) status("在线名单已刷新。");
  }, quiet);
}

let guide;
const icons = {"装备工具":"⚔️","特殊装备":"🛡️","探险工具":"🧭","食物药水":"🍎","材料矿物":"💎","建材装饰":"🧱","动物装备":"🐎","附魔":"📖","锻造材料":"🔨","红石交通":"🛤️","农牧生物":"🌱","生活用品":"🧺","其他":"📦"};
function itemDetail(){
  const item=catalog.get($("item").value);
  $("item-detail").textContent=item ? [icons[item.category]||"📦",item.category,item.label,item.english].join(" · ") : "";
  $("variant-row").hidden=!guide||!["potion","splash_potion","lingering_potion"].includes(item?.id);
}
function clearLocation(){
  $("loc-out").textContent="";
  $("loc-ground").hidden=true;
  $("loc-ground").onclick=null;
}
function locations(){
  const kind=$("loc-kind").value,poi=kind==="poi",filter=$("loc-filter");
  clearLocation();
  $("loc-new").hidden=kind!=="structure";
  $("loc-key").hidden=poi;
  filter.placeholder=poi?"命名空间:类型 或 #命名空间:标签":"例如 樱花、废弃营地、fortress";
  const choices=Object.entries(guide[kind]||{}).filter(([id,[label]])=>
    normalize(id+label).includes(normalize(filter.value.trim())));
  $("loc-key").replaceChildren(...choices.map(([id,[label,dim,stable]])=>
    new Option(label+" · "+dim.split(" / ").map(d=>dimensions[d]).join(" / ")+" · "+id+(stable?"":" · 本服手册"),id)));
  $("loc-info").textContent=poi?"仅查询世界已注册的类型或标签。未安装对应内容时可能找不到。":
    choices.length+" 项 · 标有本服手册的条目可能受版本限制。查询结果未检查落脚点。";
  toggleButtons();
}
function levels(){
  const [,max,hint]=guide.enchant[$("ench").value];
  $("level").replaceChildren(...Array.from({length:max},(_,i)=>new Option(String(i+1),i+1)));
  $("gear").textContent=hint;
}
async function loadGuide(){
  const response=await fetch(new URL("guide.json", assets));
  if(!response.ok)throw Error("地点与装备手册未加载");
  guide=await response.json();
  quickTabs=guide.kits;renderQuickGrid();
  for(const [id,[label]] of Object.entries(guide.enchant))$("ench").add(new Option(label+" · "+id,id));
  for(const [id,[,label]] of Object.entries(guide.potion))$("variant").add(new Option(label,id));
  $("supply-potion").replaceChildren(...Array.from($("variant").options,o=>new Option(o.text,o.value)));
  searchSupply();levels();locations();itemDetail();renderHunts();
}
$("loc-filter").oninput=locations;
$("loc-kind").onchange=()=>{$("loc-filter").value="";locations()};
for(const id of ["loc-key","recipient","fresh"])$(id).addEventListener("change",clearLocation);
$("item").addEventListener("change",itemDetail);
$("ench").onchange=levels;
$("loc-run").onclick=(reuse=false)=>{
  const kind=$("loc-kind").value,key=kind==="poi"?$("loc-filter").value.trim():$("loc-key").value;
  $("tp-found").hidden=true;
  const fresh=kind==="structure"&&$("fresh").checked;
  const label=kind==="poi"?key:guide[kind][key][0];
  clearLocation();
  return placeRun(async()=>{
    if(!placesState||placesPlayer!==$("recipient").value)await rpc("info");
    const {location:p,cached}=await rpc("locate",{params:{kind,key,fresh},reuse:reuse===true});
    if(!p)throw Error("未收到定位结果");
    $("loc-out").textContent=label+" · "+dimensions[p.dim]+" · X "+p.x+" / Y "+(p.y??"未知")+" / Z "+p.z+" · "+(cached?"已保存坐标":p.distance+" 格");
    if(p.dim==="overworld"){
      const scope=placesState.scope,name=placesPlayer;
      $("loc-ground").hidden=false;
      $("loc-ground").onclick=()=>{
        if(busy)return;
        if(scope!==placesState?.scope||name!==$("recipient").value){
          clearLocation();tpNote("地图或玩家已变化，请重新定位。");return;
        }
        page("home");

        $("tp-dim").value="overworld";
        $("tp-x").value=p.x;$("tp-z").value=p.z;$("tp-y").value="";
        findManualHeight();
      };
    }
    tpNote("仅定位，玩家留在原处。");
  },"正在定位 "+label+"…");
};
$("apply-ench").onclick=()=>{
  const key=$("ench").value,level=Number($("level").value),name=$("recipient").value;
  const label=guide.enchant[key][0]+" "+level;
  if(!confirm(session.label+" · 确认给 "+name+" 当前主手物品附加「"+label+"」？"))return;
  placeRun(async()=>{
    if(!placesState||placesPlayer!==name)await rpc("info");
    const result=await rpc("enchant",{params:{key,level}});
    if(!result.confirmed)throw Error("未确认附魔结果");
    status(name+" 的主手附魔已确认 · "+label);
    tpNote("");
  });
};
async function deliver(items,kitLabel,allowCustom=false){
  const name=$("recipient").value;
  if(busy||!safeName(name)||!playerNames.includes(name))return;
  const params=items.map(([key,amount,variant])=>({key,amount,variant,custom:allowCustom}));
  if(params.some(p=>!Number.isInteger(p.amount)||p.amount<1||p.amount>64||
      (!catalog.has(p.key)&&!(allowCustom&&/^[a-z0-9_]{2,48}$/.test(p.key)))||
      (p.variant!=null&&!guide?.potion[p.variant]))){
    status("请核对物品、药水种类与数量。");return;
  }
  const lines=params.map(p=>(catalog.get(p.key)?.label||p.key)+(p.variant==null?"":" · "+guide.potion[p.variant][1])+" ×"+p.amount);
  if(!confirm([session.label+" → "+name,kitLabel||"确认发放以下物品？",...lines,"已发出的物品无法自动撤回。"].join("\n")))return;
  await placeRun(async()=>{
    if(!placesState||placesPlayer!==name)await rpc("info");
    const done=[];
    for(const [i,p] of params.entries()){
      try{
        const r=await rpc("supply",{params:p});
        if(!r.confirmed)throw Error("未收到发放回执");
      }catch(e){
        throw Error("已确认 "+done.length+"/"+params.length+" 项 "+done.join("、")+"。未确认 "+lines[i]+"，请先核对背包。"+e.message);
      }
      done.push(lines[i]);status(name+" · 已确认 "+done.join("、"));
    }
    tpNote("");
  });
}
async function runPlayerAction(actionFn) {
  const name = $("recipient").value;
  if (!safeName(name) || !playerNames.includes(name)) return;
  await withConsole(async (channel) => {
    const current = await channel.command("list", parseList);
    showPlayers(current);
    if (!current.names.includes(name)) throw new Error("该玩家已经下线。");
    await actionFn(channel, name, current.names);
  });
}

async function runWorldAction(key) {
  const spec = worldCommands[key];
  if (!spec || !confirm(session.label+" · "+document.querySelector('[data-world="'+key+'"]').textContent+"？")) return;
  await withConsole(async (channel) => {
    await channel.command(spec.cmd, (out) => {
      if (/Unknown command|Syntax error/i.test(out)) return new Error("服务器拒绝了该世界命令。");
      if (spec.match.test(out)) return true;
    });
    status(spec.ok);
  });
}

const params = new URLSearchParams(location.hash.slice(1));
const target = Object.freeze({daemon:params.get("daemonId"),instance:params.get("uuid")});
const validTarget = [target.daemon,target.instance].every(x=>/^[a-f0-9]{32}$/i.test(x || ""));
if(validTarget) $("back").href = new URL("#/instances/terminal?"+new URLSearchParams({daemonId:target.daemon, instanceId:target.instance}),base);
addEventListener("hashchange",()=>location.reload());
async function checkInstance(token) {
  if (!validTarget) throw new Error("请从目标基岩服控制台打开 GM 管理中心。");
  const query = new URLSearchParams({token, daemonId:target.daemon, uuid:target.instance});
  const detail = await api("api/instance?" + query);
  if (target.daemon!=="__DAEMON__" || target.instance!=="__INSTANCE__" || detail?.instanceUuid !== target.instance || detail.config?.type !== "minecraft/bedrock" || detail.config.cwd!=="/srv/bedrock/data" || Number(detail.config.basePort)!==19132)
    throw new Error("实例不匹配，已停止操作。");
  const title = detail.config.nickname + " · 基岩版";
  $("server-name").textContent = title;
  document.title = title + " · GM 管理中心";
  if (detail.status !== 3) throw new Error("此实例未运行。启动后请刷新页面。");
  return detail;
}

async function activate() {
  const profile = await api("api/auth/");
  if (!profile?.token || !(profile.permission >= 10)) throw new Error("请使用管理员账号登录。");

  const detail = await checkInstance(profile.token);
  session = Object.freeze({...target, token: profile.token, label: detail.config.nickname, main: detail.config.cwd==="/srv/bedrock/data" && Number(detail.config.basePort)===19132});
  if(!session.main)throw new Error("试用版仅开放 19132 家庭世界");


  $("controls").hidden = false;
  await refresh();
  await updateLocation();
  clearInterval(refreshTimer);
  refreshTimer = setInterval(async () => { if (!document.hidden && !busy) { await refresh(true); if ($("recipient").value || placesPlayer || !placesState) await updateLocation(true); } }, 30000);
}

if(validTarget) activate().catch(error => status(error.message));
else { status("请从目标服务器的控制台打开本页。"); }
$("refresh").addEventListener("click", async () => { await refresh(); await updateLocation(); });
$("give-form").addEventListener("submit", (event) => {
  event.preventDefault();
  deliver([[$("item").value, Number($("amount").value),$("variant-row").hidden?undefined:$("variant").value]]);
});
$("give-custom").addEventListener("click", () => {
  const customId = cleanCustomId($("item-search").value);
  deliver([[customId, Number($("amount").value)]], null, true);
});

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    activeTab = tab.dataset.tab;
    document.querySelectorAll(".tab").forEach((t) => {
      const isActive = t === tab;
      t.classList.toggle("active", isActive);
      t.setAttribute("aria-selected", String(isActive));
    });
    renderQuickGrid();
  });
});

document.querySelectorAll("[data-amount]").forEach((btn) => {
  btn.addEventListener("click", () => { $("amount").value = btn.dataset.amount; });
});

document.querySelectorAll("[data-gamemode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const mode = btn.dataset.gamemode;
    if (!Object.hasOwn(gamemodeLabels, mode)||!confirm(session.label+" · "+$("recipient").value+" · "+gamemodeLabels[mode]+"？")) return;
    runPlayerAction(async (channel, name) => {
      await channel.command('gamemode ' + mode + ' "' + name + '"', (out) => {
        if (/No targets matched|Unknown command|Syntax error/i.test(out)) return new Error("切换游戏模式失败。");
        if (/game mode has been updated|Set .* game mode/i.test(out)) return true;
      });
      status("已将 " + name + " 切换为" + gamemodeLabels[mode] + "。");
    });
  });
});

document.querySelectorAll("[data-op]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const action = btn.dataset.op;
    if (action !== "op" && action !== "deop") return;
    if (!confirm(session.label + " · " + (action === "op" ? "授予" : "撤销") + $("recipient").value + " 的管理员权限？")) return;
    runPlayerAction(async (channel, name) => {
      await channel.command(action + ' "' + name + '"', (out) => {
        if (/No targets matched|Unknown command|Syntax error|Could not/i.test(out)) return new Error("修改管理员权限失败。");
        if (/Opped|De-opped|operator/i.test(out)) return true;
      });
      status((action === "op" ? "已将 " : "已取消 ") + name + " 的游戏内管理员权限。");
    });
  });
});

$("heal-player").addEventListener("click", () => {
  if(!confirm(session.label+" · "+$("recipient").value+" · 满血饱食？"))return;
  runPlayerAction(async (channel, name) => {
    await channel.command('effect "' + name + '" instant_health 1 10 true', (out) => {
      if (/No targets matched|Unknown command|Syntax error/i.test(out)) return new Error("恢复生命失败。");
      if (/Gave .* to/i.test(out)) return true;
    });
    await channel.command('effect "' + name + '" saturation 1 10 true', (out) => {
      if (/No targets matched|Unknown command|Syntax error/i.test(out)) return new Error("恢复饱食失败。");
      if (/Gave .* to/i.test(out)) return true;
    });
    status("已为 " + name + " 恢复满血与饱食度。");
  });
});

function renderFriends() {
  const self = $("recipient").value;
  const friends = playerNames.filter(n => n !== self);
  const picker = $("tp-target"), old = picker.value;
  picker.replaceChildren(...friends.map(n => new Option(n,n)));
  if (friends.includes(old)) picker.value = old;
  if (!friends.length) picker.add(new Option("需要另一位玩家在线",""));
  const other = picker.value;
  $("tp-who").textContent=self?"当前玩家："+self:"暂无在线玩家，可以先找挑战地点。";
  if(session?.main)prepMain();
  $("tp-friend-hint").hidden=!!other;
  $("tp-friend-hint").textContent=self?"另一个朋友上线后，就能互相传送。一个人也可以找挑战或回家。":"需要两名玩家在同一服务器在线。";
  $("tp-btn").textContent = other ? "让 "+self+" 去找 "+other : "去找朋友";
  $("tp-bring").textContent = other ? "把 "+other+" 带到 "+self+" 身边" : "把朋友带来";
  $("tp-all").textContent = self ? "让其他 "+friends.length+" 人到 "+self+" 身边集合" : "全员集合";
  $("tp-go").textContent = session?.main&&!$("tp-y").value.trim()?"自动查找地面高度":self ? "把 "+self+" 传到这里" : "传送到坐标";
}
$("recipient").addEventListener("change",renderFriends);
$("tp-target").addEventListener("change",renderFriends);
const tpNote = text => { $("tp-note").textContent = text; };
const dimensions = {overworld:"主世界", nether:"下界", the_end:"末地"};
function readPosition() {
  const dim = $("tp-dim").value;
  if (!Object.hasOwn(dimensions,dim)) throw new Error("请选择维度。");
  const xyz = ["x","y","z"].map(axis => $("tp-"+axis).value.trim());
  if (!xyz.every(v => /^-?\d{1,8}$/.test(v))) throw new Error("请填完整的 X、Y、Z 整数坐标，负数要保留负号。");
  const [x,y,z] = xyz.map(Number);
  const [low,high] = {overworld:[-63,318],nether:[1,126],the_end:[1,254]}[dim];
  if (Math.abs(x)>29999984 || Math.abs(z)>29999984 || y<low || y>high)
    throw new Error(dimensions[dim]+" 建议落脚高度 Y 为 "+low+" 到 "+high+"，请核对坐标范围。");
  return {dim,x,y,z};
}
function placeText(p) {return dimensions[p.dim]+" · "+[p.x,p.y,p.z].join(" / ");}
const placeKey = "gm-places-v1:"+target.daemon+":"+target.instance;
const retryLanding=new Set();
let placesState=null, placesPlayer="", placesChannel=null;
async function placesEndpoint(){
  const query=new URLSearchParams({token:session.token,page:"1",page_size:"10",instance_name:"Bedrock GM Service"});
  let nodes;
  {
    query.set("daemonId",target.daemon);
    const page=await api("api/service/remote_service_instances?"+query);
    nodes={[target.daemon]:{instances:page.data}};
  }
  const rows=Object.entries(nodes??{}).flatMap(([daemon,node])=>(node.instances||[])
    .filter(x=>x.config?.nickname==="Bedrock GM Service"&&x.config.type==="universal"&&x.status===3)
    .map(x=>({daemon,instance:x.instanceUuid})));
  if(rows.length!==1)throw Error("Bedrock GM Service未就绪，请检查节点连接。");
  return rows[0];
}
function encodePlace(data){
  return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data))));
}
async function rpc(op,args={},name=$("recipient").value){
  const {channel,host}=placesChannel;
  const key=Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,"0")).join("");
  const request={op,host,instance:target.instance,scope:placesState?.scope,player:name,...args};
  const data=await channel.command("GM1 "+key+" "+encodePlace(request),out=>{
    const match=out.match(new RegExp("GMR "+key+" ([A-Za-z0-9+/=]+) END"));
    if(!match)return;
    try{
      const result=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(match[1]),c=>c.charCodeAt(0))));
      return result.error?new Error(result.error):result.data;
    }catch{return new Error("地点回执无法解析。");}
  },110000);
  if(name===$("recipient").value){
    if(placesState?.scope!==data.scope||placesPlayer!==name){
      clearLocation();
      $("tp-found").hidden=true;
      $("tp-use").onclick=null;
    }
    placesPlayer=name;placesState=data;
    renderPlaces();
  }
  return data;
}
async function placeRun(fn,hint="正在检查地图…"){
  if(busy||!session)return;
  busy=true;toggleButtons();tpNote(hint);
  try{
    const detail=await checkInstance(session.token);
    if(detail.config.cwd!=="/srv/bedrock/data"||Number(detail.config.basePort)!==19132||detail.config.nickname!==session.label)throw Error("服务器已变化，请重新打开。");
    const ep=await placesEndpoint();
    placesChannel={channel:await connect(session.token,ep),host:"local"};
    await fn();
  }catch(e){
    tpNote(e.message);status(e.message);
    if(/地图已|刷新|切换/.test(e.message)){placesState=null;renderPlaces();}
  }finally{
    placesChannel?.channel.close();placesChannel=null;
    busy=false;toggleButtons();
  }
}
function locationTitle(p){return p?placeText(p):"未记录";}
function renderPlaces(){
  const n=$("recipient").value;
  const d=placesState;
  const current=n===placesPlayer;
  $("gm-world").textContent=d?"共享地点 · "+d.world+" · "+d.port:"正在连接地点库";
  $("gm-position").textContent=!n?"请选择在线玩家":current&&d?.position?locationTitle(d.position):"点击「刷新位置」获取";
  $("gm-home-label").textContent=current&&d?.home?locationTitle(d.home):"站在家里，点「设这里为家」";
  $("gm-back-label").textContent=current&&d?.back?locationTitle(d.back):"通过面板传送后可用";
  const history=$("discoveries");
  history.replaceChildren();
  for(const item of d?.discoveries||[]){
    const row=document.createElement("div"),desc=document.createElement("span"),go=document.createElement("button");
    const title=challenges[item.key]?.[0]||"探险地点";
    const heading=document.createElement("strong"),coords=document.createElement("small");
    heading.textContent=title;
    if(readyLanding(item)){
      heading.textContent+=item.landing==="interior"?" · 内部":" · 附近地表";
      if(current&&item.visited)heading.textContent+=" · 已传送";
      coords.textContent=placeText(item.point);
    }else{
      coords.textContent="X "+item.point.x+" / Z "+item.point.z+" · Y 待检测";
    }
    desc.append(heading,coords);
    travelAction(go,item,d.scope);
    row.append(desc,go);history.append(row);
  }
  if(!history.childElementCount)history.textContent="找到陆地挑战后会自动记录。";
  const rows=d?.spots||[];
  $("tp-places").replaceChildren(...rows.map(p=>{
    const row=document.createElement("div"),label=document.createElement("div"),go=document.createElement("button"),remove=document.createElement("button");
    const title=document.createElement("strong"),desc=document.createElement("small");
    title.textContent=p.name;desc.textContent=placeText(p);label.append(title,desc);
    go.type=remove.type="button";go.textContent="前往";go.className="tp-return";
    remove.textContent="删除";remove.className="secondary";
    go.onclick=()=>goPlace("go",p.name,{name:p.name});
    remove.onclick=()=>{if(confirm("从这张地图的共享收藏删除「"+p.name+"」？"))placeRun(async()=>{
      await rpc("delete",{name:p.name});tpNote("已删除收藏。");
    });};
    row.append(label,go,remove);return row;
  }));
  if(!rows.length)$("tp-places").textContent="这张地图还没有共享收藏。";
  let legacy=[];
  try {legacy=JSON.parse(localStorage.getItem(placeKey)||"[]");}catch{}
  const old=$("gm-old");
  old.replaceChildren();
  if(Array.isArray(legacy)&&legacy.length){
    old.textContent="本机旧收藏未标记地图。请核实后再导入。";
    for(const p of legacy){
      if(!p||typeof p.name!=="string"||!Object.hasOwn(dimensions,p.dim))continue;
      const b=document.createElement("button");b.className="secondary";b.textContent="导入 "+p.name+" · "+placeText(p);
      b.onclick=()=>saveManual(p.name,{dim:p.dim,x:p.x,y:p.y,z:p.z});old.append(b);
    }
  }
}
function enableLocations(){
  document.querySelectorAll("#discoveries button").forEach(b=>b.disabled=busy||!$("recipient").value||placesPlayer!==$("recipient").value);
  const ready=!!placesState;
  const active=ready&&placesPlayer===$("recipient").value&&!!placesPlayer;
  for(const id of ["gm-mark","gm-set","tp-go"])$(id).disabled=busy||!active;
  $("gm-refresh").disabled=busy||!session;
  $("gm-home").disabled=busy||!active||!placesState?.home;
  $("gm-back").disabled=busy||!active||!placesState?.back;
  $("tp-save").disabled=busy||!ready;
  $("tp-use").disabled=busy||!active;
  for(const b of document.querySelectorAll("#tp-places button,#gm-old button"))b.disabled=busy||!ready||(b.classList.contains("tp-return")&&!active);
  for(const b of document.querySelectorAll("#tp-btn,#tp-bring,#tp-all")) b.disabled=busy||!active||playerNames.length<2;
}
function updateLocation(quiet=false){
  const previous=$("tp-note").textContent;
  return placeRun(async()=>{
    await rpc("info");
    if($("recipient").value)await rpc("position");
    tpNote(quiet?previous:"");
  },quiet?previous:"正在读取玩家位置和地图…");
}
$("recipient").addEventListener("change",()=>{renderPlaces();$("tp-found").hidden=true;updateLocation();});
$("gm-refresh").onclick=updateLocation;
function goPlace(op,label,args={}){
  const name=$("recipient").value;
  if(!name||name!==placesPlayer||!confirm(session.label+"\n让 "+name+" 前往"+label+"？\n将检查落点，成功后可返回。"))return;
  placeRun(async()=>{
    const d=await rpc(op,args);
    tpNote(name+" 已到达"+label+" · "+placeText(d.point));
  },"正在加载落点并检查周围方块…");
}
$("gm-home").onclick=()=>goPlace("home","家");
$("gm-back").onclick=()=>goPlace("back","上一个位置");
$("gm-set").onclick=()=>{
  const n=$("recipient").value;
  if(placesState?.home&&!confirm("用 "+n+" 当前的位置更新家？"))return;
  placeRun(async()=>{const d=await rpc("sethome");tpNote("已为 "+n+" 设置家 · "+placeText(d.home));});
};
function validPlaceName(name){
  if(!name||name.length>24){tpNote("请给地点起个名字，最多 24 个字。");return false;}
  return !placesState?.spots.some(p=>p.name===name)||confirm("更新这张地图的共享地点「"+name+"」？");
}
$("gm-mark").onclick=()=>{
  const name=$("gm-title").value.trim()||"地点 "+new Date().toLocaleString("sv-SE").slice(5,19);
  if(!validPlaceName(name))return;
  placeRun(async()=>{const d=await rpc("save",{name});$("gm-title").value="";tpNote("已收藏「"+name+"」 · "+placeText(d.position));});
};
function saveManual(name,point){
  if(!validPlaceName(name))return;
  placeRun(async()=>{await rpc("manual",{name,point});tpNote("已保存共享地点「"+name+"」。");});
}
$("tp-save").onclick=()=>{if(session?.main&&!$("tp-y").value.trim())return findManualHeight();try{saveManual($("tp-name").value.trim(),readPosition());}catch(e){tpNote(e.message);}};
renderPlaces();

const challenges = {
  trial_chambers:["试炼密室","打怪闯关 · 推荐","在地下找铜块和凝灰岩走廊。带好盾牌、食物和火把，沿阶梯往下挖，别垂直向下挖。"],
  pillager_outpost:["掠夺者前哨站","地面战斗 · 中等","找高高的木塔。先在远处观察，带盾牌防弩箭。"],
  ancient_city:["远古城市","潜行探险 · 困难","在地下深处，声音可能引来监守者。准备羊毛，尽量潜行。"],
  mansion:["林地府邸","林间战斗 · 困难","带盾和弓，先清理入口，留心唤魔者召唤的恼鬼。"],
  temple:["神庙 / 雪屋 / 女巫小屋","解谜寻宝","这些建筑共用 temple。沙漠神殿中央有压力板，别直接跳下去。"],
  mineshaft:["废弃矿井","地下探险","从地面找洞口，带牛奶应对洞穴蜘蛛，沿路插火把。"],
  stronghold:["要塞","寻找末地传送门","落点在地面。带末影之眼找传送门房间，先记下返程点。"],
  trail_ruins:["古迹废墟","考古 · 轻松","带刷子清理可疑沙砾，不要直接挖碎。"],
  ruined_portal:["废弃传送门","修复传送门","主世界和下界都有，注意岩浆块与熔岩。"],
  buried_treasure:["埋藏的宝藏","海滩寻宝","带铲子在沙滩附近找宝箱，留意潮水下的空气。"],
  shipwreck:["沉船","海上寻宝","备好船和水下呼吸，找藏宝图，随时留出上浮路线。"],
  ruins:["海底废墟","水下考古","带刷子和水下呼吸，当心溺尸。"],
  monument:["海底神殿","守卫者 · 困难","准备夜视、水下呼吸和备用药水。牛奶也会清除有益效果。"],
  fortress:["下界要塞","下界 · 烈焰棒","先到下界，备抗火、盾牌和方块，留意凋灵骷髅。"],
  bastion_remnant:["堡垒遗迹","下界 · 高风险","装备金甲仍要避开猪灵蛮兵，开箱前先留好退路。"],
  end_city:["末地城","末地 · 鞘翅","先到末地，带缓降药水和末影珍珠。鞘翅在末地船上。"],
  village:["村庄","找村民 · 轻松","在地面附近找房屋和农田，可以与村民交易。"]
};
$("tp-y").addEventListener("input",renderFriends);
function prepMain() {
  $("tp-origin").textContent="优先使用本地图已保存的坐标。决定前往后再检查落点。找新地点请用高级定位。";
  $("tp-y").placeholder="自动查找";
  $("tp-details").querySelector(".sub").textContent="主世界只填 X、Z 就能找附近的地面。试炼密室和远古城市会优先检查内部，其余地点只检查地面。";
}
function readyLanding(item){
  return ["interior","surface"].includes(item?.landing)&&item.point?.dim==="overworld"&&
    ["x","y","z"].every(axis=>Number.isInteger(item.point[axis]));
}

function travelAction(button,item,scope){
  const token=scope+":"+item.id;
  const ready=readyLanding(item),retry=retryLanding.has(token);
  button.hidden=false;
  button.textContent=retry?"重新检查落点":ready?"传送":"检查落点";
  button.classList.toggle("secondary",!ready||retry);
  button.onclick=()=>{
    if(busy||scope!==placesState?.scope)return;
    if(!ready||retry)return scoutMain(item.key,item.id,retry);
    const name=$("recipient").value;
    const label=challenges[item.key][0]+" · "+placeText(item.point);
    if(!name||name!==placesPlayer||!confirm(session.label+"\n让 "+name+" 前往"+label+"？\n将检查落点，成功后可返回。"))return;
    placeRun(async()=>{
      try{
        const d=await rpc("visit",{id:item.id,point:item.point});
        tpNote(name+" 已到达"+label);
        $("tp-found").hidden=true;
      }catch(e){
        retryLanding.add(token);
        renderPlaces();
        $("tp-found").hidden=false;
        $("tp-found-name").textContent=label;
        $("tp-location").textContent=e.message;
        $("tp-guide").textContent="请先核对玩家位置。重新检查只查落点，不会传送。";
        travelAction($("tp-use"),item,scope);
        $("tp-found").scrollIntoView({block:"center"});
        throw e;
      }
    },"正在加载落点并检查周围方块…");
  };
}
async function findMain(key){
  const area=$("tp-found"),button=$("tp-use"),name=$("recipient").value;
  area.hidden=false;button.hidden=true;button.onclick=null;
  $("tp-found-name").textContent=challenges[key][0];
  $("tp-location").textContent="正在查找坐标…";$("tp-guide").textContent="";
  await placeRun(async()=>{
    if(!placesState||name!==placesPlayer)await rpc("info");
    const d=await rpc("find",{key});
    area.hidden=false;
    $("tp-location").textContent=(d.cached?"已保存坐标":"新发现")+" · X "+d.structure.x+" / Z "+d.structure.z+" · Y "+(d.structure.y??"待检测")+(d.structure.distance?" · "+"首次距离"+" "+d.structure.distance+" 格":"");
    $("tp-guide").textContent=challenges[key][2];
    const item=d.discoveries?.find(x=>x.id===d.discovery)||{id:d.discovery,key,landing:"pending"};
    travelAction(button,item,d.scope);
    if(readyLanding(item)){
      $("tp-location").textContent="已保存落点"+" · "+placeText(item.point);
      tpNote("传送前自动复核，不重复搜索。");
    }else tpNote("尚未检查落点，不会移动玩家。");
  });
  if($("tp-location").textContent==="正在查找坐标…")$("tp-location").textContent=$("tp-note").textContent;
}
async function scoutMain(key,id,rescan=false){
  if(busy)return;
  const [label,,tip]=challenges[key];
  const player=$("recipient").value;
  const area=$("tp-found"),button=$("tp-use");
  area.hidden=false;area.scrollIntoView({block:"center"});
  $("tp-found-name").textContent=label;
  $("tp-location").textContent="正在查找建筑和落点高度…";
  $("tp-guide").textContent="通常需要几秒到一分钟。不需要填 Y，玩家会留在原地。";
  button.hidden=true;button.onclick=null;
  let ready=false;
  await placeRun(async()=>{
    if(!placesState || player!==placesPlayer)await rpc("info");
    const d=await rpc("landing",{key,id,rescan});
    const p=d.point;
    if(!Number.isInteger(p?.y)||!Number.isInteger(p.x)||!Number.isInteger(p.z)||d.port!==19132)
      throw new Error("没有确认到完整落点，未传送。请重新查找。");
    const inside=d.landing==="interior";
    const where=inside?label+"内部":label+"附近的地面";
    $("tp-found-name").textContent=where+" · 已找到落点";
    $("tp-location").textContent="X "+p.x+"　Y "+p.y+"　Z "+p.z;
    $("tp-guide").textContent=(inside?"已检查地板和站立空间，里面可能有怪物。":(key==="ancient_city"||key==="trial_chambers")?"内部没有通过检查，只到附近地面，还需要自己找入口。":"已检查附近地面。")+tip;
    area.hidden=false;ready=true;
    retryLanding.delete(d.scope+":"+id);
    travelAction(button,{key,id,point:p,landing:d.landing},d.scope);
    renderPlaces();
    tpNote(player?"已自动确定高度。确认传送前还会再检查落点。":"已找到位置，玩家上线后请重新查找。");
  },"正在自动寻找 "+label+" 的落点…");
  if(!ready){
    area.hidden=false;
    button.hidden=false;button.textContent="重新检查落点";
    button.onclick=()=>scoutMain(key,id,true);
    $("tp-location").textContent="暂时没有可用落点";
    $("tp-guide").textContent=$("tp-note").textContent+" 请稍后重试或换个地点，不要猜高度。";
  }
}
function findManualHeight(){
  const x=$("tp-x").value.trim(),z=$("tp-z").value.trim();
  if(![x,z].every(v=>/^-?\d{1,8}$/.test(v)))return tpNote("请填写 X 和 Z。");
  if($("tp-dim").value!=="overworld")return tpNote("下界和末地请使用已收藏的位置，或输入确认过的高度。");
  const go=$("tp-go");
  go.textContent="正在查找附近地面…";
  return placeRun(async()=>{
    const d=await rpc("scout",{key:{x:Number(x),z:Number(z)}});
    const p=d.point;
    if(!Number.isInteger(p?.y)||d.port!==19132)throw new Error("没有确认到高度，未传送。");
    if($("tp-x").value.trim()!==x||$("tp-z").value.trim()!==z||$("tp-y").value.trim()||$("tp-dim").value!=="overworld")throw new Error("输入已变更，请重新查找。");
    for(const k of ["x","y","z"])$("tp-"+k).value=p[k];
    tpNote("已填入附近的完整落点 "+placeText(p)+"。请核对后再点传送或保存。");
  },"正在查找附近地面高度，暂不移动玩家…").finally(()=>renderFriends());
}

function locateChallenge(key){
  if(session?.main&&!busy&&land.has(key))return findMain(key);
}
const familyGroups={
  rescue:{night:"夜视 3 分钟",water:"水下呼吸 3 分钟",fire:"抗火 3 分钟",clear:"清除全部效果",spectator:"旁观找人",survival:"切回生存"},
  birth:{here:"当前位置重生","clear-spawn":"取消个人重生点"},
  "spawn-actions":{spawn:"指定个人重生点","world-spawn":"修改世界出生点"},
  rules:{time:"查时间",weather:"查天气",coords:"查坐标显示",keep:"查死亡不掉落",pvp:"查玩家互伤",grief:"查生物破坏"},
  adjust:{"coords-on":"显示坐标","pvp-off":"关闭互伤","grief-off":"关闭生物破坏","daylock-on":"锁定昼夜","daylock-off":"恢复昼夜",peaceful:"和平难度",easy:"简单难度",normal:"普通难度",thunder:"雷暴天气"},
  access:{"allow-list":"查看名单","allow-on":"开启白名单","allow-add":"允许加入","allow-remove":"移出名单",kick:"暂时下线"},
  announce:{say:"发送全员提醒"}
};
for(const message of ["十分钟后集合","准备吃饭啦","五分钟后关服，请先回家"]){
  const b=document.createElement("button");b.textContent=message;
  b.onclick=()=>{$("notice").value=message};$("presets").append(b);
}
for(const [group,items] of Object.entries(familyGroups)){
  for(const [action,label] of Object.entries(items)){
    const personal=["rescue","birth"].includes(group)||action==="spawn"||action==="kick";
    const b=document.createElement("button");
    b.textContent=label;b.dataset.family=action;b.className="secondary "+(personal?"player-action":"world-action");
    $(group).append(b);
    b.onclick=async()=>{
      const out=$("family-result"),name=$("recipient").value,params={action};
      if(busy||!session)return;
      b.parentNode.after(out);
      if(personal&&!playerNames.includes(name)){out.textContent="请重新选择在线玩家。";return}
      let impact=personal?name:"全服";
      if(group==="spawn-actions"){
        const values=["x","y","z"].map(k=>$("spawn-"+k).value.trim());
        if(!values.every(v=>/^-?\d{1,8}$/.test(v))){out.textContent="请输入完整的 X、Y、Z 整数坐标。";return}
        const [x,y,z]=values.map(Number);
        params.point={dim:"overworld",x,y,z};impact+=" · "+placeText(params.point);
      }
      if(["allow-add","allow-remove"].includes(action)){
        params.name=$("allow-name").value.trim();
        if(!safeName(params.name)){out.textContent="请核对玩家名";return}
        impact=params.name;
      }
      if(action==="kick")impact+=" · 可重新加入";
      if(action==="allow-on")impact+=" · 名单外的玩家将无法加入";
      if(action==="say"){params.message=$("notice").value.trim();impact+=" · "+params.message}
      if(action==="world-spawn")impact+=" · 影响新玩家和没有个人重生点的玩家";
      if(action==="peaceful")impact+=" · 可能清除已有敌对生物";
      if(action==="clear")impact+=" · 有益效果也会消失";
      if(action==="survival")impact+=" · 请先确认脚下有地面";
      if(group!=="rules"&&action!=="allow-list"&&!confirm([session.label,impact,label+"？"].join("\n")))return;
      if(session.token==="demo"){out.textContent="离线演示不执行家庭操作。";return}
      out.textContent="正在核对地图和回执…";
      let receipt;
      await placeRun(async()=>{
        if(!placesState||placesPlayer!==name)await rpc("info");
        if($("recipient").value!==name)throw Error("玩家已切换，请重选");
        const data=await rpc("family",{params},name);
        if(!data.receipt)throw Error("未收到游戏确认，请先查看游戏内状态。");
        receipt=label+" · "+impact+" · "+data.receipt;
        tpNote("");
      });
      out.textContent=receipt||$("tp-note").textContent||"未确认结果";
    };
  }
}

const land=new Set(["trial_chambers","village","ancient_city","pillager_outpost","mansion","temple","mineshaft","stronghold","trail_ruins"]);
const sea=new Set(["shipwreck","monument","ruins","buried_treasure"]);
let huntTab="全部挑战";
function renderHunts(){
  const q=normalize($("hunt-query").value.trim());
  const entries=Object.entries(challenges).map(([key,card])=>[key,...card,"structure",land.has(key)?"陆地":sea.has(key)?"海洋":"跨维度"]);
  if(guide){
    for(const [kind,group] of [["structure","营地"],["biome","群系"]]){
      for(const [key,[name,dims,stable]] of Object.entries(guide[kind])){
        if(kind==="structure"&&Object.hasOwn(challenges,key))continue;
        entries.push([key,name,dims.split(" / ").map(d=>dimensions[d]).join(" / ")+(stable?"":" · 版本限定"),"按当前维度定位，实际结果取决于游戏版本与地图。",kind,group]);
      }
    }
  }
  const list=$("tp-choices");
  list.replaceChildren();
  for(const [key,label,hint,tip,kind,group] of entries){
    if(q?!normalize(key+label+hint+tip+group).includes(q):huntTab==="全部挑战"?!Object.hasOwn(challenges,key):group!==huntTab)continue;
    const b=document.createElement("button"), title=document.createElement("strong"), desc=document.createElement("span");
    b.type="button";b.className="quick-card";b.dataset.challenge=key;
    title.textContent=label;desc.textContent=hint+" · "+"查坐标";b.append(title,desc);
    b.onclick=async()=>{
      if(busy)return;
      clearLocation();$("tp-found").hidden=true;$("advanced-locate").open=false;
      if(land.has(key)){
        const request=locateChallenge(key);
        $("tp-found").scrollIntoView({block:"center"});
        await request;
        return;
      }
      $("loc-kind").value=kind;$("loc-filter").value="";$("fresh").checked=false;
      locations();$("loc-key").value=key;toggleButtons();
      $("advanced-locate").open=true;
      $("loc-info").textContent=label+" · "+tip+(!playerNames.length?" 请先选择在线玩家。":"");
      $("advanced-locate").scrollIntoView({block:"start"});
      if(!$("loc-run").disabled)await $("loc-run").onclick(true);
    };
    list.append(b);
  }
  $("hunt-total").textContent=(q?"全目录搜索":huntTab)+" · "+list.childElementCount+" 项"+(list.childElementCount?"":"，试试中文名或英文 ID");
  for(const tab of $("hunt-tabs").children)tab.setAttribute("aria-pressed",String(!q&&tab.textContent===huntTab));
  toggleButtons();
}
for(const group of ["全部挑战","陆地","海洋","跨维度","营地","群系"]){
  const tab=document.createElement("button");tab.type="button";tab.textContent=group;
  tab.onclick=()=>{huntTab=group;$("hunt-query").value="";renderHunts()};
  $("hunt-tabs").append(tab);
}
$("hunt-query").oninput=()=>{
  if(!$("hunt-query").value.trim())huntTab="全部挑战";
  renderHunts();
};
const pages={family:["family"],teleport:["teleport"],kits:["kits","items","enchants"],world:["player","world","permissions"]};
function page(key){
  const modes=["friend","explore","home"];
  const travel=modes.includes(key);
  const sections=pages[travel?"teleport":key];
  for(const section of Object.values(pages).flat())$(section).hidden=!sections.includes(section);
  for(const b of document.querySelectorAll("[data-page]")){
    b.setAttribute("aria-pressed",String(b.dataset.page===key));
    if(travel&&b.dataset.page===key)$("travel-title").textContent=b.textContent;
  }
  for(const mode of modes)$("tp-"+mode).hidden=key!==mode;
  $("gm-locations").hidden=key!=="home";
}
for(const b of document.querySelectorAll("[data-page]"))b.onclick=()=>{
  page(b.dataset.page);
  if(b.dataset.page==="explore")$("hunt-tabs").firstElementChild.click();
  document.querySelector(".dock").scrollIntoView({block:"nearest"});
};
function supplySelection(){
  const value=$("supply-choice").value;
  const kit=value.startsWith("kit:")?Object.values(quickTabs).flat()[Number(value.slice(4))]:null;
  const item=catalog.get(value);
  return {kit,item};
}
function showSupply(){
  const {kit,item}=supplySelection();
  $("supply-count").hidden=!item;
  $("supply-potion").hidden=!item||!["potion","splash_potion","lingering_potion"].includes(item.id);
  $("supply-preview").textContent=kit?kit.desc:item?.id||"没有匹配项";
  $("supply-send").disabled=busy||!playerNames.length||(!kit&&!item)||(!$("supply-potion").hidden&&!guide);
}
function searchSupply(){
  const query=normalize($("supply-search").value.trim()),select=$("supply-choice"),old=select.value;
  const options=[];
  Object.values(quickTabs).flat().forEach((kit,i)=>{
    if(normalize(kit.label+" "+kit.desc).includes(query))options.push(new Option("套装 · "+kit.label,"kit:"+i));
  });
  for(const item of catalog.values()){
    if([item.id,item.label,item.english].some(t=>normalize(t).includes(query)))options.push(new Option("物品 · "+item.label,item.id));
  }
  select.replaceChildren(...options);
  if(options.some(o=>o.value===old))select.value=old;
  showSupply();
}
$("supply-search").oninput=searchSupply;
$("supply-choice").onchange=showSupply;
$("supply-send").onclick=async()=>{
  const {kit,item}=supplySelection(),qty=$("supply-qty");
  if(busy||(!kit&&!item)||(!kit&&!qty.reportValidity()))return;
  const out=$("supply-result");
  out.textContent="";
  $("status").textContent="";
  await deliver(kit?kit.items:[[item.id,Number(qty.value),$("supply-potion").hidden?undefined:$("supply-potion").value]],kit?.label);
  out.textContent=$("status").textContent;
  $("status").textContent="";
};
page("family");
renderHunts();

function teleport(mode) {
  if(mode==="position"){
    if(session?.main&&!$("tp-y").value.trim())return findManualHeight();
    try{const point=readPosition();goPlace("point",placeText(point),{point});}catch(e){tpNote(e.message);}
    return;
  }
  const self=$("recipient").value,other=$("tp-target").value;
  const senders=mode==="all"?playerNames.filter(n=>n!==self):[mode==="bring"?other:self];
  const dest=mode==="visit"?other:self;
  if(!senders.length||!senders.every(safeName)||!safeName(dest)||senders.includes(dest))return;
  const msg="把 "+senders.join("、")+" 送到 "+dest+" 身边";
  if(!confirm(session.label+"\n"+msg+"？每位玩家会分别记录返回点。"))return;
  placeRun(async()=>{
    let done=0;
    try{
      for(const from of senders){
        tpNote("正在检查 "+from+" 的传送位置…");
        await rpc("friend",{friend:dest},from);done++;
      }
    }catch(e){throw Error("已确认 "+done+"/"+senders.length+" 人。"+e.message);}
    tpNote("已传送："+msg);
  });
}

for(const [id,mode] of Object.entries({"tp-btn":"visit","tp-bring":"bring","tp-all":"all","tp-go":"position"}))
  $(id).onclick=()=>teleport(mode);

document.querySelectorAll("[data-world]").forEach((btn) => {
  btn.addEventListener("click", () => runWorldAction(btn.dataset.world));
});

$("item-search").addEventListener("input", () => { visibleItems = 80; renderItems(); });
$("item-category").addEventListener("change", () => { visibleItems = 80; renderItems(); });
$("item-more").addEventListener("click", () => { visibleItems += 80; renderItems(); });

renderQuickGrid();
renderItems();
loadGuide().catch(error=>status(error.message));
loadCatalog().catch((error) => { $("item-count").textContent = error.message; });

$("language").onclick=()=>{
  if(busy)return;
  const lang=document.documentElement.lang==="en"?"zh":"en";
  try{localStorage.setItem("bedrock-gm-language",lang)}catch{}
  const next=new URL(lang==="en"?"players-en.html":"players.html",assets);
  next.hash=location.hash;location.assign(next);
};
