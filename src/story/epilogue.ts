import type {Closing,Scene} from './types.ts'

export const epilogueTitles={
  team:'Появление команды',
  'team-photo':'Командный снимок',
  'closing-letter':'Общее послание',
  postcard:'Новогодняя открытка'
}
export function epilogue(ending:Closing):Scene[]{
  return [
    {id:'team',next:'team-photo',actions:[
      {op:'assemble',walk:true},{op:'say',actor:'narrator',text:ending.invitation}
    ]},
    {id:'team-photo',next:'closing-letter',actions:[{op:'groupPhoto'}]},
    {id:'closing-letter',next:'postcard',actions:[{op:'letter',text:ending.message}]},
    {id:'postcard',next:null,actions:[{op:'postcard'}]}
  ]
}
