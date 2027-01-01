// One timeline drives key travel, the editor and the sound mix.
export const assertion='expect(total).toBe(30)'
export const strokes=Array.from(assertion,(letter,i)=>({
 at:(254+Math.round(37*i/(assertion.length-1)))/30, key:({'(':'9',')':'0'})[letter]??letter.toUpperCase(),
 shift:letter==='B'||letter==='('||letter===')'
}))
export const keys=[...strokes,{at:9.83,key:'return'},{at:13.7,key:'cmd'},{at:13.9,key:'S'}]
