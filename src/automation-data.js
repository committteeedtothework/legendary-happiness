export function appendAutomationBlocks(blocks) {
  let tile = Math.max(...blocks.map((b,i) => (b.artTile ?? i*3)+3));
  function add(key,name,color,extra) {
    blocks.push({key,name,color,edition:true,automation:true,internal:true,transparent:true,
      solid:false,hardness:0,tier:0,artTile:tile,artOwner:true,...extra});
    tile += 3;
  }
  for (const [facing,direction] of ["down","north","east","south","west"].entries()) {
    add(facing ? `hopper_${direction}` : "hopper","Hopper","#5d6971",{
      internal:facing!==0,shape:"hopper",state:{facing},solid:true,
      drop:"hopper",tool:"pickaxe",tier:1,hardness:3,
    });
  }
  for (let signal = 0; signal <= 15; signal++)
    add(signal ? `redstone_wire_${signal}` : "redstone_wire","Redstone Dust","#a83433",{
      shape:"wire",signal,drop:"redstone",
    });
  add("ender_chest","Ender Chest","#366260",{
    internal:false,shape:"ender_chest",solid:true,hardness:22.5,
    tool:"pickaxe",tier:1,drop:"obsidian",light:7,
  });
  for (const powered of [false,true]) {
    add(powered ? "stone_button_on" : "stone_button","Stone Button","#999b97",{
      shape:"button",switchPowered:powered,internal:powered,drop:"stone_button",hardness:0.5,
    });
    add(powered ? "stone_pressure_plate_on" : "stone_pressure_plate","Stone Pressure Plate","#a0a19a",{
      shape:"pressure_plate",switchPowered:powered,internal:powered,drop:"stone_pressure_plate",hardness:0.5,
    });
    add(powered ? "lever_on" : "lever","Lever","#86837a",{
      shape:"lever",switchPowered:powered,internal:powered,drop:"lever",hardness:0.5,
    });
    add(powered ? "redstone_lamp_on" : "redstone_lamp","Redstone Lamp","#b27446",{
      shape:"cube",signalLamp:true,light:powered?15:0,internal:powered,
      drop:"redstone_lamp",solid:true,transparent:false,hardness:0.3,
    });
  }
}
export function appendAutomationItems({ITEMS,B,CREATIVE_ITEMS,shaped}) {
  for (const [id,name,color] of [["hopper","Hopper","#5d6971"],["lever","Lever","#86837a"],["redstone_lamp","Redstone Lamp","#b27446"],["ender_chest","Ender Chest","#366260"],["stone_button","Stone Button","#999b97"],["stone_pressure_plate","Stone Pressure Plate","#a0a19a"]]) {
    ITEMS[id] = {id,name,color,block:B[id],stack:64,edition:true};
    CREATIVE_ITEMS.push(id);
  }
  shaped("hopper","hopper",1,["I I","ICI"," I "],{I:"iron_ingot",C:"chest"});
  shaped("ender_chest","ender_chest",1,["OOO","OEO","OOO"],{O:"obsidian",E:"eye_of_ender"});
  shaped("stone_button","stone_button",1,["S"],{S:"stone"});
  shaped("stone_pressure_plate","stone_pressure_plate",1,["SS"],{S:"stone"});
  shaped("lever","lever",1,["S","C"],{S:"stick",C:"cobble"});
  shaped("redstone_lamp","redstone_lamp",1,[" R ","RGR"," R "],{R:"redstone",G:"glowstone"});
}
