// Read-only visual fixtures using real page components and synthetic test data.
// Output stays in /tmp; no sign-in bypass or preview route is added to the app.
import { build } from "esbuild";
import { mkdir, writeFile, readFile, readdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const root = process.cwd();
const out = "/tmp/employee-manager-theme-check";
await mkdir(out, { recursive: true });
const employees = [
  { id: "fixture-cook", name: "Example Cook", jobRole: "Cook", email: "cook@example.test", mobileNumber: null, joinDate: "2026-01-01", grossMonthlySalary: 22000, active: true, attendanceRequired: true },
  { id: "fixture-driver", name: "Example Driver", jobRole: "Driver", email: null, mobileNumber: null, joinDate: "2026-02-01", grossMonthlySalary: 20000, active: false, attendanceRequired: false },
];
const mocks = {
  "react-query": `
    export class QueryClient { invalidateQueries() {} }
    export const useQuery = (options) => {
      const key = options.queryKey[0];
      const data = options.enabled === false ? undefined :
        key === "/api/employees" ? ${JSON.stringify(employees)} :
        key === "/api/employee-work-locations" ? {} : [];
      return { data, isLoading:false, isError:false, isFetching:false, refetch(){} };
    };
    export const useMutation = () => ({mutate(){},isPending:false,isError:false});
    export const useQueryClient = () => new QueryClient();
  `,
  auth: `export const useAuth=()=>({user:{id:"test",role:"super_admin"},isAdmin:true,isSuperAdmin:true,isLoading:false});`,
  tenant: `export const useTenant=()=>({tenantSlug:"fixture",tenantPath:p=>"/t/fixture"+p});`,
  toast: `export const useToast=()=>({toast(){}});`,
  api: `export const apiRequest=()=>{throw new Error("Visual fixtures do not make requests")}; export const queryClient={invalidateQueries(){}};`,
};
const plugin = {
  name: "readonly-theme-fixtures",
  setup(builder) {
    builder.onResolve({ filter: /^@tanstack\/react-query$/ }, () => ({ path: "react-query", namespace: "theme-mock" }));
    for (const [pattern, name] of [
      [/\/hooks\/useAuth$/, "auth"], [/\/contexts\/TenantContext$/, "tenant"],
      [/\/hooks\/use-toast$/, "toast"], [/\/lib\/queryClient$/, "api"],
    ]) builder.onResolve({ filter: pattern }, () => ({ path: name, namespace: "theme-mock" }));
    builder.onLoad({ filter: /.*/, namespace: "theme-mock" }, args => ({ contents: mocks[args.path], loader: "js" }));
    builder.onResolve({ filter: /^@\// }, args => ({ path: path.join(root, "client/src", `${args.path.slice(2)}.tsx`) }));
    builder.onResolve({ filter: /^@shared\// }, args => ({ path: path.join(root, "shared", `${args.path.slice(8)}.ts`) }));
  },
};
const entry = `
import React from "react";
import {Router} from "wouter";
import EmployeeList from "./client/src/pages/EmployeeList";
import Overtime from "./client/src/pages/Overtime";
import {LoansSummary} from "./client/src/components/loans/LoansSummary";
export function Fixture({page}) {
 const content=page==="employees"?<EmployeeList/>:page==="overtime"?<Overtime/>:
   <><h1>Loans &amp; Advances</h1><LoansSummary
    data={{outstandingTotal:"1234.56",accountCount:1,rows:[{employeeId:"fixture-cook",name:"Example Cook",jobRole:"Cook",active:true,account:{id:"account",openingBalance:"2000.00",openingBalanceDate:"01/10/2026",monthlyDeduction:"500.00",currentBalance:"1234.56"}},{employeeId:"fixture-driver",name:"Example Driver",jobRole:"Driver",active:false,account:null}]}}
    isLoading={false} isError={false} isFetching={false} onRetry={()=>{}} onSelectEmployee={()=>{}} selectedEmployeeId=""/></>;
 return <Router ssrPath={"/t/fixture/"+page}><div className="app-shell min-h-screen bg-gray-50">
  <nav className="bg-white border-b"><div className="max-w-6xl mx-auto flex flex-wrap items-center gap-4 px-6 py-4"><strong>Employee Manager</strong><span>Dashboard</span><span className="!bg-[#2b4942] !text-white !font-semibold rounded-md px-3 py-2">{page}</span></div></nav>
  <main className="app-page max-w-6xl mx-auto py-6 px-4 sm:px-6 lg:px-8">{content}</main>
 </div></Router>
}
`;
const bundle = path.join(root, "node_modules/.cache/theme-fixture.mjs");
await build({
  stdin: { contents: entry, resolveDir: root, loader: "tsx" },
  bundle: true, outfile: bundle, platform: "node", format: "esm", jsx: "automatic",
  banner: { js: 'import {createRequire} from "node:module"; const require = createRequire(import.meta.url);' },
  external: ["react", "react-dom", "react/jsx-runtime"], plugins: [plugin],
});
const { Fixture } = await import(pathToFileURL(bundle).href);
globalThis.window = { location: { search: "" } };
const assets = await readdir(path.join(root, "dist/public/assets"));
const css = await readFile(path.join(root, "dist/public/assets", assets.find(name => name.endsWith(".css"))), "utf8");
for (const page of ["employees", "overtime", "loans"]) {
  const html = renderToStaticMarkup(React.createElement(Fixture, { page }));
  await writeFile(path.join(out, `${page}.html`), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style><title>Read-only ${page} styling fixture</title></head><body>${html}</body></html>`);
}
console.log(`Read-only theme fixtures: ${out}`);
