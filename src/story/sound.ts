import {localFile} from './paths.ts'
import type {MusicPhase,Track} from './types.ts'

const key='hkw-audio-v1'
const transition=1.8
type Level={music:number,effects:number,muted:boolean}
type PlayingTrack={source:AudioBufferSourceNode,gain:GainNode}
const clamp=(value:number)=>Math.max(0,Math.min(1,value))

export function musicPhase(scene:string):MusicPhase{
  if(scene==='intro'||scene.startsWith('intro-'))return 'intro'
  return ['finale','greeting','team','team-photo','closing-letter','postcard'].includes(scene)?'finale':'adventure'
}
function storedLevel():Level{
  const fallback={music:.35,effects:.72,muted:false}
  try{
    const saved=JSON.parse(globalThis.window?.localStorage?.getItem(key)??'null')
    if(!saved)return fallback
    return {
      music:Number.isFinite(saved.music)?clamp(saved.music):fallback.music,
      effects:Number.isFinite(saved.effects)?clamp(saved.effects):fallback.effects,
      muted:saved.muted===true
    }
  }catch{return fallback}
}

// Blend across the in-memory PCM seam. The original source file is untouched.
export function blendLoop(buffer:AudioBuffer,seconds:number){
  const n=Math.min(Math.floor(buffer.sampleRate*seconds),Math.floor(buffer.length/4))
  for(let channel=0;channel<buffer.numberOfChannels;channel++){
    const data=buffer.getChannelData(channel)
    for(let i=0;i<n;i++){
      const progress=i/n,index=data.length-n+i
      data[index]=data[index]*(1-progress)+data[i]*progress
    }
  }
  return n/buffer.sampleRate
}

export class Mixer{
  readonly level=storedLevel()
  private context?:AudioContext
  private bed?:GainNode
  private scoreBus?:GainNode
  private effects?:GainNode
  private playing=new Map<string,AudioBufferSourceNode>()
  private files=new Map<string,AudioBuffer>()
  private requests=new Map<string,Promise<AudioBuffer|undefined>>()
  private scores=new Map<string,Promise<AudioBuffer|undefined>>()
  private loopOffsets=new WeakMap<AudioBuffer,number>()
  private active?:PlayingTrack
  private fading?:PlayingTrack
  private desired?:Track
  private next?:Track
  private warmTimer?:ReturnType<typeof setTimeout>
  private generation=0
  private rate=1
  get needsGesture(){return !!this.context&&this.context.state!=='running'&&!this.level.muted}

  unlock(){
    const Context=window.AudioContext??(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext
    if(!Context)return
    try{
      this.context??=new Context()
      if(!this.bed){
        const ctx=this.context
        this.effects=ctx.createGain()
        this.effects.gain.value=this.level.effects
        this.effects.connect(ctx.destination)
        this.scoreBus=ctx.createGain()
        this.scoreBus.gain.value=this.level.muted?0:this.level.music
        this.scoreBus.connect(ctx.destination)
        this.bed=ctx.createGain()
        this.bed.gain.value=.42
        this.bed.connect(this.effects)
      }
      void this.context.resume().catch(()=>{})
      if(this.desired&&!this.level.muted&&this.currentScore!==this.desired.file)void this.startDesired(this.generation)
    }catch{}
  }

  updateLevel(change:Partial<Level>){
    if(change.music!==undefined)this.level.music=clamp(change.music)
    if(change.effects!==undefined)this.level.effects=clamp(change.effects)
    if(change.muted!==undefined)this.level.muted=change.muted
    try{globalThis.window?.localStorage?.setItem(key,JSON.stringify(this.level))}catch{}
    const now=this.context?.currentTime??0
    this.scoreBus?.gain.setTargetAtTime(this.level.muted?0:this.level.music,now,.08)
    this.effects?.gain.setTargetAtTime(this.level.effects,now,.08)
    this.unlock()
  }

  private async decode(path:string){
    const ctx=this.context
    if(!ctx)return
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),9000)
    try{
      const response=await fetch(localFile('./media/'+path),{signal:controller.signal})
      if(response.ok)return await ctx.decodeAudioData(await response.arrayBuffer())
    }catch{}
    finally{clearTimeout(timer)}
  }

  async load(paths:Set<string>,warn:(message:string)=>void){
    if(!this.context)return
    await Promise.all([...paths].map(async path=>{
      if(this.files.has(path))return
      if(!this.requests.has(path))this.requests.set(path,this.decode(path))
      const buffer=await this.requests.get(path)
      this.requests.delete(path)
      if(buffer)this.files.set(path,buffer)
      else warn('Не удалось воспроизвести '+path)
    }))
  }
  private score(track:Track){
    if(!this.scores.has(track.file)){
      const request=this.decode(track.file)
      this.scores.set(track.file,request)
      void request.then(buffer=>{
        if(!buffer&&this.scores.get(track.file)===request)this.scores.delete(track.file)
      })
    }
    return this.scores.get(track.file)!
  }

  setScore(track?:Track,next?:Track){
    if(track?.file===this.desired?.file)return
    clearTimeout(this.warmTimer)
    this.desired=track
    this.next=next
    const generation=++this.generation
    for(const file of this.scores.keys())if(file!==track?.file&&file!==next?.file)this.scores.delete(file)
    if(track&&!this.level.muted)void this.startDesired(generation)
    else this.fadeCurrent()
  }

  private disconnect(track?:PlayingTrack){
    if(!track)return
    track.source.onended=null
    try{track.source.stop()}catch{}
    track.source.disconnect()
    track.gain.disconnect()
  }

  private fadeCurrent(){
    const track=this.active
    if(!track||!this.context)return
    this.disconnect(this.fading)
    const time=this.context.currentTime
    this.active=undefined
    this.currentScore=undefined
    this.fading=track
    track.gain.gain.cancelScheduledValues(time)
    track.gain.gain.setValueAtTime(track.gain.gain.value,time)
    track.gain.gain.linearRampToValueAtTime(0,time+transition)
    track.source.onended=()=>{
      if(this.fading===track)this.fading=undefined
      this.disconnect(track)
    }
    track.source.stop(time+transition)
  }

  private async startDesired(generation:number){
    const ctx=this.context,track=this.desired
    if(!ctx||!track||this.level.muted)return
    const buffer=await this.score(track)
    if(generation!==this.generation)return
    if(this.currentScore===track.file)return
    this.fadeCurrent()
    if(!buffer)return
    try{
      this.active=this.startTrack(buffer,track,generation)
      this.currentScore=track.file
      const next=this.next
      if(next)this.warmTimer=setTimeout(()=>{
        if(generation===this.generation&&!this.level.muted)void this.score(next)
      },transition*1000)
    }catch{}
  }
  private currentScore?:string

  private startTrack(buffer:AudioBuffer,track:Track,generation:number,holding=false):PlayingTrack{
    const ctx=this.context!,time=ctx.currentTime
    const gain=ctx.createGain(),source=ctx.createBufferSource()
    source.buffer=buffer
    source.loop=!!track.loop||holding
    if(source.loop){
      const offset=this.loopOffsets.get(buffer)??blendLoop(buffer,holding ? .65 : 1)
      this.loopOffsets.set(buffer,offset)
      source.loopStart=offset
      source.loopEnd=buffer.duration
    }
    gain.gain.setValueAtTime(0,time)
    gain.gain.linearRampToValueAtTime(track.gain,time+transition)
    if(!source.loop&&buffer.duration>transition*2){
      gain.gain.setValueAtTime(track.gain,time+buffer.duration-transition)
      gain.gain.linearRampToValueAtTime(0,time+buffer.duration)
    }
    source.connect(gain)
    gain.connect(this.scoreBus!)
    const active={source,gain}
    source.onended=()=>{
      if(this.active!==active)return
      this.active=undefined
      this.disconnect(active)
      if(generation===this.generation&&track.tail){
        const [from,to]=track.tail.map(t=>Math.floor(t*buffer.sampleRate))
        const length=Math.min(to,buffer.length)-from
        if(length<=0)return
        try{
          const loop=ctx.createBuffer(buffer.numberOfChannels,length,buffer.sampleRate)
          for(let index=0;index<buffer.numberOfChannels;index++)
            loop.copyToChannel(buffer.getChannelData(index).subarray(from,from+length),index)
          this.active=this.startTrack(loop,{...track,gain:track.gain*.8},generation,true)
        }catch{}
      }
    }
    source.start()
    return active
  }

  private duck(speaking:boolean){
    if(this.context)this.bed?.gain.setTargetAtTime(speaking ? .10 : this.desired ? .18 : .42,this.context.currentTime,.08)
  }
  duration(path:string){return (this.files.get(path)?.duration??0)*1000}

  stop(channel:string){
    const source=this.playing.get(channel)
    if(source){
      source.onended=null
      try{source.stop()}catch{}
      source.disconnect?.()
    }
    this.playing.delete(channel)
    if(channel==='speech')this.duck(false)
  }
  play(channel:'speech'|'music'|'effect',path?:string){
    this.stop(channel)
    const ctx=this.context,buffer=path&&this.files.get(path)
    if(!ctx||!buffer)return 0
    try{
      const source=ctx.createBufferSource()
      source.buffer=buffer
      source.loop=channel==='music'
      source.playbackRate.value=this.rate
      source.connect(source.loop?this.bed!:channel==='effect'?this.effects!:ctx.destination)
      if(channel==='speech'||channel==='music')this.duck(channel==='speech'||this.playing.has('speech'))
      source.onended=()=>{
        if(this.playing.get(channel)===source){
          this.playing.delete(channel)
          source.disconnect?.()
          if(channel==='speech')this.duck(false)
        }
      }
      source.start()
      this.playing.set(channel,source)
      return buffer.duration*1000
    }catch{return 0}
  }
  speed(value:number){
    this.rate=value
    this.playing.forEach(source=>{source.playbackRate.value=value})
  }
  reset(){
    this.generation++
    clearTimeout(this.warmTimer)
    this.desired=undefined
    this.next=undefined
    this.currentScore=undefined
    this.disconnect(this.active)
    this.disconnect(this.fading)
    this.active=undefined
    this.fading=undefined
    this.scores.clear()
    this.stop('speech')
    this.stop('music')
    this.stop('effect')
  }
}
