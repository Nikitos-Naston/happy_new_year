import type {Direction} from '../model.ts'
export type Point={x:number,y:number}
export type Track={file:string,gain:number,loop?:boolean,tail?:[number,number]}
export type MusicPhase='intro'|'adventure'|'finale'
export type Texture={w:number,h:number,frames:number}
export type Closing={invitation:string,message:string,cast:string[],textures:Record<string,Texture>}
export type Landmark=Point&{icon:string,label:string}
type GatherPoint=Point&{recipient?:string,label?:string,button?:string,actions?:Action[],icon?:string}
export type BoardAction={op:'board',mode:'setup'|'play'|'victory'|'pack',actor:string,image:string,clip:string,die:string,box:string,
  sounds:{roll:string,step:string,card:string,win:string}}
export type TaskBoardAction={op:'taskBoard',people:{actor:string,label:string,icon:string}[],
  tasks:{id:string,actor:string,text:string,icon:string,actions:Action[]}[]}
export type CourtAction={op:'court',actor:string,ball:string,rim:Point,floor:number,opposite?:Point,resting?:Point,score?:[number,number],
  sounds:{pass:string,bounce:string,rim:string,net:string,cheer:string}}
export type BasketShot={op:'basketShot',actor:string,clip?:string,play?:'practice'|'match',
  alternate?:string,recover?:string,result?:'hit'|'miss',award?:1|2,side?:0|1,final?:boolean,park?:boolean,ms:number}
export type BasketPass={op:'basketPass',actor:string,to:string,prompt?:boolean,ms:number}
type Area={minX:number,maxX:number,minY:number,maxY:number}
export type Action=
 | {op:'assemble',walk:boolean}
 | {op:'groupPhoto'}
 | {op:'letter',text:string}
 | {op:'postcard'}
 | BoardAction
 | TaskBoardAction
 | CourtAction | BasketShot | BasketPass
 | {op:'photo',text:string,ms:number}
 | {op:'planView',view:'work'|'review'|'hide'}
 | {op:'planNote',id:string,text:string,ms:number}
 | {op:'planStatus',id:string,status:'done'|'later',ms:number}
 | {op:'breath',ms:number}&Point
 | {op:'sequence',actions:Action[]}
 | {op:'parallel',actions:Action[],sync?:'voice'}
 | {op:'choice',text:string,options:{label:string,actions:Action[],feedback?:string,strength?:number}[],answer?:number,auto?:boolean}
 | {op:'order',text:string,labels:string[],correct:number[],retry:string,confirm:string}
 | {op:'assign',people:{actor:string,label:string}[],tasks:{actor:string,text:string,actions:Action[]}[]}
 | {op:'say'|'caption'|'greet',text:string,actor?:string,voice?:string,closing?:string,signature?:string,bubble?:boolean,speaker?:string,mark?:'wave'|'steam',badge?:string}
 | {op:'location',name:string}&Point
 | {op:'show',actor:string,dir:Direction,base?:boolean}&Point
 | {op:'companion',actor:string,name:string,height:number,dir?:Direction,follow?:string,source:'item'|'image'|'walk'}&Point
 | {op:'react',actor:string,kind:'scan'|'thinking'|'joy'|'thanks'|'music'|'question'|'wave',ms:number,target?:Point}
 | {op:'vehicle',name:string,powered:boolean}&Point
 | {op:'vehicleState',state:'power'|'open'|'close',ms:number}
 | {op:'depart',distance:number,ms:number}
 | {op:'modules',actor:string,text:string,labels:string[],points:Point[]}
 | {op:'sendSpark',to:Point,ms:number}
 | {op:'move',actor:string,ms:number,clip?:string}&Point
 | {op:'face',actor:string,dir:Direction}
 | {op:'hide',actor:string}
 | {op:'camera',ms:number,zoom?:number}&Point
 | {op:'effect',ms:number,color?:string,to?:Point}&Point
 | {op:'animate',actor:string,name:string,ms:number,hold?:boolean,fps?:number}
 | {op:'item',name:string}&Point
 | {op:'collect'|'control',actor:string,text:string,name?:string,goal?:Point,area?:Area}
 | {op:'gather',actor:string,name?:string,source?:'item',highlight?:boolean,quick?:boolean,mode?:'interview'|'conversation'|'signs',landmarks?:Landmark[],points:GatherPoint[],area:Area,text:string,confirm:string}
 | {op:'prop',id:string,name:string,x:number,y:number,ms?:number,actor?:string,opacity?:number,height?:number,foreground?:boolean,angle?:number,depth?:number}
 | {op:'opacity',id:string,to:number,ms:number}
 | {op:'rotate',id:string,by:number,ms:number}
 | {op:'cutaway',name:string,ms:number}
 | {op:'notice',text:string,ms:number}
 | {op:'label',text:string,size:number,ms?:number,foreground?:boolean,color?:string}&Point
 | {op:'steam'}&Point
 | {op:'lantern',radius:number,ms:number}&Point
 | {op:'passerby',name:string,from:Point,stop:Point,to:Point,ms:number}
 | {op:'spark'|'light',actor:string,ms:number,to?:Point,from?:Point}
 | {op:'wait',ms:number}
 | {op:'fade',to:number,ms:number}
 | {op:'music',file:string,optional?:boolean}
 | {op:'sound',file:string}
 | {op:'weather',intensity:number,ms:number}
 | {op:'silence'}
export type Scene={id:string,next:string|null,actions:Action[]}
export type Film={
 publicId:string,title?:string,hero:string,heroHeight?:number,lamp:number,names:Record<string,string>,
 scenes:Scene[],textures:Record<string,Texture>,
 textMode?:boolean,soundtrack?:Partial<Record<MusicPhase,Track>>,closing?:Closing,
 art?:Record<string,number>,
 locations:Record<string,{kind:'town'|'image'|'placeholder',width:number,height:number,image?:string,tree?:[number,number],snow?:boolean,windowSnow?:Area,walls?:Area[]}>
}
export type Animate=(ms:number,draw?:(t:number)=>void,complete?:AbortSignal)=>Promise<void>
export type RunActions=(actions:Action[])=>Promise<void>
export type StageAction=(Action&{signalStrength?:number})|{op:'title',text:string,ms:number}
export interface Stage {
  voiceDuration(path:string):number
  reset():void
  scene(id:string):void
 act(a:StageAction,animate:Animate,run?:RunActions):Promise<number|void>
}
