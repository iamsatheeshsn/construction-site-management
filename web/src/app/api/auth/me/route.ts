import { ownerRoute, reply } from "@/lib/api";

export const GET = ownerRoute(async (_request, _body, { user }) => reply({ name: user.name, phone: user.phone }));
