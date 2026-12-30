const files:Record<string,string>=JSON.parse(globalThis.document?.getElementById('sample')?.textContent||'{}')
export const localFile=(url:string)=>files[url]??url
