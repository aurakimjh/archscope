import {callOwnedHTTP} from '../../wails-owned-http.mjs';
// This realm owns fetch, Response and parsing together. Only complete JSON
// values (or text/error values) cross back; no Response or input bytes escape.
self.onmessage=async ({data})=>{
  try {self.postMessage({protocol:'archscope-owned-http-v1',ok:true,value:await callOwnedHTTP(data)});}
  catch(error){self.postMessage({protocol:'archscope-owned-http-v1',ok:false,name:error?.name,message:error?.message,cause:error?.cause});}
  finally{self.close();}
};
