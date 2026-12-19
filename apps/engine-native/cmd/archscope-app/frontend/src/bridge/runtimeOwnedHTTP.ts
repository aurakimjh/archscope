import {callWailsOwnedHTTP} from '../../wails-http-worker.mjs';
export function requestOwnedHTTP(originURL:string,clientId:string,objectID:number,method:number,windowName:string,args:unknown,RuntimeError:ErrorConstructor):Promise<unknown>{
  return callWailsOwnedHTTP({originURL,clientId,objectID,method,windowName,args},()=>
    new Worker(new URL('./httpResponse.worker.mjs',import.meta.url),{type:'module'}),RuntimeError);
}
