// This worker has no imports, fetches or UI access. It owns one full input and
// closes after returning all standard JSON values through structured cloning.
self.onmessage = ({data}) => {
  try {
    const value = JSON.parse(new TextDecoder().decode(data));
    self.postMessage({protocol:'archscope-binding-json-v1', ok:true, value});
  } catch (error) {
    self.postMessage({protocol:'archscope-binding-json-v1', ok:false,
      name:error?.name, message:error?.message});
  } finally {
    self.close();
  }
};
