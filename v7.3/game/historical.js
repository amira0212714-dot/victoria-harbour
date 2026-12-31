export async function openHistoricalBuild(entry,parts){
 const response=await fetch(new URL('./light/game.js',import.meta.url));
 if(!response.ok)throw Error('Historical source unavailable');
 const lines=(await response.text()).match(/[^\n]*\n|[^\n]+$/g);
 const source=parts.map(p=>typeof p==='string'?p:lines.slice(...p).join('')).join('');
 const absolute=source.replace(/import\('([.][^']+)'\)/g,(_,path)=>'import('+JSON.stringify(new URL(path,entry).href)+')');
 const address=URL.createObjectURL(new Blob([absolute],{type:'text/javascript'}));
 try{await import(address)}finally{URL.revokeObjectURL(address)}
}
