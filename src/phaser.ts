import Phaser from 'phaser'
import { GameState } from './game.ts'
import { pixelsPerUnit, viewport } from './model.ts'
import cast from './cast.json'

export function mount(state:GameState, walks:HTMLImageElement[]){
  class Plaza extends Phaser.Scene {
    actor!:Phaser.GameObjects.Sprite
    shadow!:Phaser.GameObjects.Ellipse
    create(){
      const {ground,props}=state.world
      this.textures.addCanvas('ground',ground)
      this.add.image(0,0,'ground').setOrigin(0)
      props.forEach(({x,y,image,depth},i)=>{
        this.textures.addCanvas('prop'+i,image)
        this.add.image(x,y,'prop'+i).setOrigin(0).setDepth(depth)
      })
      walks.forEach((img,i)=>this.textures.addSpriteSheet(cast[i].id,img,{frameWidth:96,frameHeight:128}))
      const p=state.player
      this.shadow=this.add.ellipse(p.x,p.y,18,5,0x263e76,.42)
      this.actor=this.add.sprite(p.x,p.y,state.id,p.frame).setScale(.25).setOrigin(.5,30/32)
      this.cameras.main.setZoom(pixelsPerUnit).setBounds(0,0,ground.width,ground.height).startFollow(this.actor,true)
      const resize=()=>{
        state.view=viewport(innerWidth,innerHeight)
        this.scale.resize(state.view.canvasWidth,state.view.canvasHeight)
      }
      window.addEventListener('resize',resize)
      this.events.once('shutdown',()=>window.removeEventListener('resize',resize))
      resize()
    }
    update(_time:number,delta:number){
      state.tick(delta/1000)
      const {x,y,frame}=state.player
      if(this.actor.texture.key!==state.id)this.actor.setTexture(state.id)
      this.actor.setFrame(frame).setPosition(Math.round(x),Math.round(y)).setDepth(y+.1)
      this.shadow.setPosition(Math.round(x),Math.round(y)).setDepth(y)
    }
  }
  new Phaser.Game({
    type:Phaser.CANVAS, parent:'game', width:state.view.canvasWidth, height:state.view.canvasHeight,
    pixelArt:true, roundPixels:true, antialias:false, scene:Plaza,
    banner:false, audio:{noAudio:true}, input:{keyboard:false,touch:false,mouse:false}
  })
}
