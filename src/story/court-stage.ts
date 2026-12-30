import type Phaser from 'phaser'
import {Basketball,arc,releaseFrame,shootingPose,type BallPoint,type ShotResult} from './basketball.ts'
import type {Animate,BasketPass,BasketShot,CourtAction,Point} from './types.ts'

type Player={
  position:()=>Point
  scale:number
  pose:(frame:number,jump:number,clip?:string)=>void
  restore:()=>void
}
const round=Math.round

export class CourtStage{
  readonly game:Basketball
  private readonly ball:Phaser.GameObjects.Image
  private readonly shadow:Phaser.GameObjects.Ellipse
  private readonly net:Phaser.GameObjects.Graphics
  private readonly front:Phaser.GameObjects.Graphics
  private readonly court:CourtAction
  private readonly player:(id:string)=>Player
  private readonly report:(file:string)=>void
  private readonly scoreboard:HTMLOutputElement

  constructor(scene:Phaser.Scene,court:CourtAction,player:(id:string)=>Player,report:(file:string)=>void,
    scoreboard:HTMLOutputElement){
    this.court=court
    this.player=player
    this.report=report
    this.scoreboard=scoreboard
    this.game=new Basketball(court.actor,court.score)
    if(court.opposite){
      const other=court.opposite
      this.hoop(scene.add.graphics().setDepth(other.y+12),other,other.y+court.floor-court.rim.y,-1)
      this.mesh(scene.add.graphics().setDepth(other.y+14),other,0)
    }
    this.hoop(scene.add.graphics().setDepth(court.floor),court.rim,court.floor,1)
    this.net=scene.add.graphics().setDepth(court.floor+1)
    this.front=scene.add.graphics().setDepth(955)
    this.ball=scene.add.image(0,0,court.ball).setDepth(954)
    this.ball.setScale(18/this.ball.width)
    this.shadow=scene.add.ellipse(0,0,9,3,0x151c34,.48)
    this.swish(0)
    this.scoreboard.hidden=!court.score
    this.refreshScore()
    if(court.resting){
      this.game.phase='bounce'
      this.put({...court.resting,height:0})
    }else this.tick()
  }

  private hoop(g:Phaser.GameObjects.Graphics,rim:Point,floor:number,side:number){
    const {x,y}=rim
    const post=x+side*22
    const board=x+side*9
    g.fillStyle(0x261e38).fillRect(post-3,y-14,6,floor-y+16)
      .fillStyle(0x8b8797).fillRect(post-2,y-13,2,floor-y+12)
      .fillStyle(0x50445b).fillRect(post-5,floor-3,10,5)
      .lineStyle(4,0x6a6279).lineBetween(board,y-13,post,y-13)
      .fillStyle(0x4a3b52).fillRect(board-8,y-22,16,19)
      .fillStyle(0xe0d4c8).fillRect(board-7,y-21,14,17)
      .fillStyle(0xffefcf).fillRect(board-7,y-21,13,2)
      .lineStyle(1,0xa37069).strokeRect(board-5,y-14,10,8)
      .fillStyle(0x81586a).fillRect(Math.min(x,board),y-2,Math.abs(board-x)+2,2)
      .lineStyle(2,0xdf7963).strokeEllipse(x,y,16,6)
  }

  private mesh(g:Phaser.GameObjects.Graphics,{x,y}:Point,motion:number){
    const middle=round(motion)
    g.clear().lineStyle(1,0xf1dfd1,.85)
    for(let i=-1;i<=1;i++){
      g.lineBetween(x+i*7,y+2,x+middle+i*4,y+12)
      g.lineBetween(x+i*7,y+2,x+middle-i*4,y+12)
    }
    g.lineBetween(x+middle-4,y+12,x+middle+4,y+12)
  }

  private swish(motion:number){
    this.mesh(this.net,this.court.rim,motion)
    const {x,y}=this.court.rim
    this.front.clear().lineStyle(1,0xffa07b).lineBetween(x-7,y+2,x+7,y+2)
  }

  private hand(actor:string):BallPoint{
    const player=this.player(actor)
    const p=player.position()
    return {x:p.x+7*player.scale,y:p.y,height:13*player.scale}
  }

  private put(p:BallPoint){
    this.game.ball=p
    this.ball.setPosition(round(p.x),round(p.y-p.height))
    this.shadow.setPosition(round(p.x),round(p.y)).setDepth(p.y+.025)
      .setAlpha(Math.max(.12,.48-p.height*.005)).setScale(Math.max(.48,1-p.height*.013),1)
  }

  private refreshScore(){
    const [home,away]=this.game.score
    this.scoreboard.value=home+' : '+away
  }

  tick(){
    if(this.game.phase==='ready'||this.game.phase==='aiming')this.put(this.hand(this.game.owner))
  }

  async pass(action:BasketPass,animate:Animate){
    if(!this.game.pass(action.actor))throw Error('Для передачи нужен мяч')
    const from=this.hand(action.actor),to=this.hand(action.to)
    this.report(this.court.sounds.pass)
    await animate(action.ms,t=>this.put(arc(from,to,t,10)))
    this.game.catch(action.to)
  }

  async shot(action:BasketShot,result:ShotResult,animate:Animate){
    if(!this.game.shoot(action.actor,result))throw Error('Для броска нужен мяч')
    const player=this.player(action.actor),p=player.position()
    const {scale}=player
    await animate(action.ms*.26,t=>{
      const pose=shootingPose(t,scale,!!action.clip)
      player.pose(pose.frame,pose.jump,action.clip)
      this.put({x:p.x+pose.hand.x,y:p.y,height:pose.hand.height})
    })
    const from=this.game.ball
    const {rim,floor}=this.court
    const hit=result==='hit'
    const contact={x:rim.x+(hit?0:8),y:floor,height:floor-rim.y+(hit?0:5)}
    this.game.release()
    await animate(action.ms*.74,t=>{
      const follow=Math.min(1,t*3)
      const frame=releaseFrame+Math.min(2,Math.floor(follow*3))
      player.pose(frame,(7*(1-follow))*scale,action.clip)
      this.put(arc(from,contact,t,27+Math.abs(from.x-contact.x)*.045))
    })
    player.restore()
    this.game.land(action.side??0,action.award??0,!!action.final)
    this.refreshScore()
    this.report(hit?this.court.sounds.net:this.court.sounds.rim)
    const landing={x:rim.x+(hit?0:-20),y:floor+4,height:0}
    await animate(hit?450:550,t=>{
      const path=arc(contact,landing,t,hit?0:8)
      if(hit){
        path.height=contact.height*(1-t*t)
        this.swish(3*Math.sin(t*Math.PI*4)*(1-t))
      }
      this.put(path)
    })
    this.report(this.court.sounds.bounce)
    const rebound={...landing,x:landing.x-13,y:landing.y+4}
    await animate(310,t=>this.put(arc(landing,rebound,t,6)))
    if(action.park)return
    if(hit&&action.award)this.report(this.court.sounds.cheer)
    const recipient=action.recover??action.actor
    const hand=this.hand(recipient)
    await animate(330,t=>this.put(arc(rebound,hand,t,3)))
    this.game.catch(recipient)
  }
}
