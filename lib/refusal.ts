// What a service refuses, as plain data: the status a route answers with,
// and the body it sends. Routes reply with refusalReply, in lib/replies.

export interface Refusal {
  status: number;
  body: { error: string; message?: string; [more: string]: unknown };
}

export const refusal = (status: number, body: Refusal["body"]): Refusal => ({ status, body });
