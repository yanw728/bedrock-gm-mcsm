session={main:true,label:"19132 家庭世界",token:"demo"};

$("back").remove();
$("controls").hidden=false;
$("server-name").textContent="离线演示 · 所有数据均为模拟，无法操作游戏";
showPlayers({online:2,capacity:10,names:["Alex","Sam"]});
withConsole=async()=>status("离线演示不会发送游戏指令");
placeRun=async fn=>{try{await fn()}catch(e){tpNote(e.message)}finally{toggleButtons()}};
const demoMap={scope:"demo",world:"模拟世界",port:19132,spots:[],discoveries:[]};
const demoPlayers={};
rpc=async(op,args={})=>{
  const n=$("recipient").value;
  const state=demoPlayers[n]??={position:{dim:"overworld",x:10,y:68,z:20},visits:new Set()};
  const result={};
  if(op==="locate"){
    result.location={...state.position,x:128,z:-320,y:null,distance:364,dim:guide[args.params.kind]?.[args.params.key]?.[1].split(" / ")[0]||"overworld"};
  }else if(["find","landing","scout"].includes(op)){
    const key=args.key;
    const i=Object.keys(challenges).indexOf(key);
    const point={dim:"overworld",x:key.x??745+i*120,y:[-23,68,-50,72][i]??72,z:key.z??1167+i*200};
    if(op==="find"){
      result.cached=demoMap.discoveries.some(d=>d.key===key);
      if(!result.cached)demoMap.discoveries.unshift({id:i+1,point,key,landing:"pending"});
      Object.assign(result,{structure:point,discovery:i+1});
    }else{
    if(op==="landing")demoMap.discoveries=demoMap.discoveries.filter(d=>d.key!==key);
    Object.assign(result,{point,landing:[0,2].includes(i)?"interior":"surface",structure:point});
    if(i>=0){
      result.discovery=i+1;
      if(!demoMap.discoveries.some(d=>d.id===i+1))demoMap.discoveries.unshift({id:i+1,point,key,landing:result.landing});
    }
    }
  }else if(op==="sethome")state.home=state.position;
  else if(["visit","home","back","point","go"].includes(op)){
    const dest=args.point||state[op]||demoMap.spots.find(p=>p.name===args.name);
    if(!dest)throw Error("尚无可用地点");
    state.back=state.position;state.position=result.point=dest;
    if(op==="visit")state.visits.add(args.id);
  }else if(["save","manual","delete"].includes(op)){
    demoMap.spots=demoMap.spots.filter(p=>p.name!==args.name);
    if(op!=="delete")demoMap.spots.push({...args.point||state.position,name:args.name});
  }else if(!["info","position"].includes(op))throw Error("演示版未模拟这个操作");
  placesPlayer=n;
  placesState={...demoMap,...state,...result,discoveries:demoMap.discoveries.map(d=>({...d,visited:state.visits.has(d.id)}))};
  renderPlaces();return placesState;
};
updateLocation();
status("");
