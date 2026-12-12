import { ITEMS } from "./data.js";
import { POTIONS } from "./brewing-data.js";

export function paintBrewingItem(c,id) {
  if (!ITEMS[id]?.brewArt) return false;
  const fill = (color,x,y,w,h) => {
    c.fillStyle = color;
    c.fillRect(x*2,y*2,w*2,h*2);
  };
  const potion = POTIONS.get(id);
  if (potion) {
    fill("#354553",5,2,6,3);
    fill("#95714e",6,2,4,2);
    fill("#536f7b",6,5,4,2);
    fill("#45616d",4,7,8,7);
    fill("#344756",5,14,6,1);
    fill(potion.color,5,9,6,4);
    fill("#accbd2",5,7,1,3);
    fill("#d3e8df",4,8,1,1);
    if (potion.variant !== "regular")
      fill(potion.variant === "long" ? "#e46c55" : "#f6d578",8,11,2,1);
  } else if (id === "glistering_melon_slice") {
    fill("#675a36",2,8,12,3); fill("#c49944",3,9,10,3);
    fill("#d49c4e",3,7,10,3); fill("#f6d971",4,8,7,2);
    fill("#fff0a2",8,7,2,1); fill("#9f6541",6,8,1,1);
  } else if (id === "rabbit_foot") {
    fill("#664739",3,7,5,6); fill("#8e6045",5,5,7,7);
    fill("#bc8e62",5,6,6,4); fill("#dbad77",6,6,5,2);
    fill("#9f7154",3,10,3,2);
  } else {
    fill("#513a45",3,6,10,6); fill("#765148",4,5,8,8);
    fill("#a97869",5,6,6,5); fill("#463535",7,7,4,4);
    fill("#d19b87",6,6,2,1);
  }
  return true;
}
