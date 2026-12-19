import {readWailsWorkerJSON} from "../../wails-worker-json.mjs";

export function readWailsJSONResponse(response: Response): Promise<unknown> {
  return readWailsWorkerJSON(response, () =>
    new Worker(new URL("./jsonResponse.worker.mjs", import.meta.url), {type:"module"}));
}
