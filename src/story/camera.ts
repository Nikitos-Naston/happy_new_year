import {pixelsPerUnit} from '../model.ts'
import type {Point} from './types.ts'

type Size={width:number,height:number}

function clampCenter(value:number,span:number,visible:number){
  const half=Math.min(span,visible)/2
  return Math.min(span-half,Math.max(half,value))
}

export function cameraFrame(view:Size,map:Size|undefined,focus:Point,zoom:number){
  const scale=Math.max(pixelsPerUnit*zoom,map?view.width/map.width:0,map?view.height/map.height:0)
  return {
    zoom:scale,
    x:map?clampCenter(focus.x,map.width,view.width/scale):focus.x,
    y:map?clampCenter(focus.y,map.height,view.height/scale):focus.y
  }
}

export function cameraPan(view:Size,map:Size|undefined,from:Point,to:Point,zoom:number,progress:number){
  // Clamp both endpoints at the current zoom: a waypoint off the visible
  // edge should not make the camera coast to a stop halfway through a move.
  const start=cameraFrame(view,map,from,zoom)
  const end=cameraFrame(view,map,to,zoom)
  return {x:start.x+(end.x-start.x)*progress,y:start.y+(end.y-start.y)*progress}
}
