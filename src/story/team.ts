import type {Point} from './types.ts'

export const photoView={x:304,y:191,width:298,height:280}
export const treeStar={x:397,y:227}
export const treeLamps=[
  [-5,-73],[6,-72],[-11,-57],[0,-54],[11,-57],
  [-17,-40],[-6,-36],[6,-36],[17,-40],
  [-24,-21],[-12,-18],[0,-16],[12,-18],[24,-21]
] as const

export type TeamMember={id:string,at:Point,from:Point,delay:number}
export function teamFormation(cast:string[],hero:string):TeamMember[]{
  if(cast.length!==15||new Set(cast).size!==15||!cast.includes(hero))
    throw Error('Для снимка нужны 15 разных участников')
  // Usually the narrator stands beside the hero. In the author's own film the
  // hero is the narrator, so the other fourteen take the remaining places.
  const narrator=hero===cast[0]?undefined:cast[0]
  const others=cast.filter(id=>id!==hero&&id!==narrator)
  return Array.from({length:15},(_,index)=>{
    const row=Math.floor(index/5),column=index%5
    const at={x:435+column*25,y:[383,418,453][row]}
    const id=index===12?hero:index===13&&narrator?narrator:others.shift()!
    const from=row===0?{x:at.x-25,y:at.y}:row===1?{x:at.x+24,y:at.y}:{x:at.x,y:474}
    return {id,at,from,delay:[0,200,395][row]}
  })
}
