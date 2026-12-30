import type {Point} from './types.ts'

export type BallPoint=Point&{height:number}
export type ShotResult='hit'|'miss'
export type Side=0|1

// Hand landmarks measured in the approved 48×48 east-facing strip.
// Frame three is the first frame with the arm fully extended.
const hands=[{x:6,y:-14},{x:8,y:-16},{x:7,y:-22},{x:10,y:-26}]
export const releaseFrame=3
export function shootingPose(progress:number,scale:number,authored:boolean){
  const frame=Math.min(releaseFrame,Math.floor(progress*(releaseFrame+1)))
  const jump=[0,0,3,7,3,0][frame]*scale
  const hand=hands[Math.min(frame,releaseFrame)]
  return {frame,jump,hand:{x:hand.x*scale,height:(authored?-hand.y:[12,15,20,24][Math.min(frame,releaseFrame)])*scale+jump}}
}

export function arc(from:BallPoint,to:BallPoint,t:number,rise:number):BallPoint{
  return {
    x:from.x+(to.x-from.x)*t,
    y:from.y+(to.y-from.y)*t,
    height:from.height+(to.height-from.height)*t+4*rise*t*(1-t)
  }
}

export function shotZone(misses:number){
  return Math.min(.38,.17+misses*.075)
}

export class Basketball {
  owner:string
  ball:BallPoint={x:0,y:0,height:0}
  phase:'ready'|'aiming'|'throw'|'flight'|'bounce'|'pass'='ready'
  readonly score:[number,number]
  result?:ShotResult
  misses=0
  finished=false

  constructor(owner:string,score:[number,number]=[0,0]){
    this.owner=owner
    this.score=[...score]
  }
  aim(actor:string){
    if(this.phase!=='ready'||this.owner!==actor||this.finished)return false
    this.phase='aiming'
    return true
  }
  shoot(actor:string,result:ShotResult){
    if(!['ready','aiming'].includes(this.phase)||this.owner!==actor||this.finished)return false
    this.phase='throw'
    this.result=result
    return true
  }
  release(){
    if(this.phase==='throw')this.phase='flight'
  }
  land(side:Side,points:number,final:boolean){
    if(this.phase!=='flight')return false
    this.phase='bounce'
    this.misses=this.result==='hit'?0:this.misses+1
    if(this.result==='hit'){
      this.score[side]+=points
      this.finished=final
    }
    return true
  }
  pass(actor:string){
    if(this.phase!=='ready'||this.owner!==actor||this.finished)return false
    this.phase='pass'
    return true
  }
  catch(actor:string){
    if(this.phase!=='pass'&&this.phase!=='bounce')return
    this.owner=actor
    this.phase='ready'
  }
  readPower(power:number):ShotResult{
    return Math.abs(power-.58)<=shotZone(this.misses)?'hit':'miss'
  }
}
