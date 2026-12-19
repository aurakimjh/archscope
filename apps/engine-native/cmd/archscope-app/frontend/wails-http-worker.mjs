export function callWailsOwnedHTTP(request,createWorker,RuntimeError=Error){
  return new Promise((resolve,reject)=>{
    const worker=createWorker();let settled=false;
    const finish=(error,value)=>{
      if(settled)return;settled=true;
      worker.onmessage=worker.onerror=worker.onmessageerror=null;
      worker.terminate();error?reject(error):resolve(value);
    };
    worker.onmessage=({data})=>{
      if(!data||data.protocol!=='archscope-owned-http-v1'||typeof data.ok!=='boolean')return finish(new Error('Invalid owned HTTP reply'));
      if(data.ok)return finish(null,data.value);
      const classes={ReferenceError,TypeError,SyntaxError,RangeError,RuntimeError,Error};
      const ErrorType=Object.hasOwn(classes,data.name)?classes[data.name]:Error;
      const error=new ErrorType(typeof data.message==='string'?data.message:'Owned HTTP failed');
      error.cause=data.cause;finish(error);
    };
    worker.onerror=event=>{event.preventDefault?.();finish(new Error('Owned HTTP worker failed'));};
    worker.onmessageerror=()=>finish(new Error('Owned HTTP reply could not be cloned'));
    try{worker.postMessage(request);}catch(error){finish(error);}
  });
}
