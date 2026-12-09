import {execFileSync} from "node:child_process";
import {copyFileSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import path from "node:path";

const root=path.resolve(import.meta.dirname,"..");
if(!process.argv[2]) throw new Error("Provide the existing Sites source checkout directory.");
const target=path.resolve(process.argv[2]);
const manifest=JSON.parse(readFileSync(path.join(target,".openai/hosting.json"),"utf8"));
if(manifest.project_id!=="appgprj_6af365ba6b9081918676d112442e6e0f") throw new Error("Target is not the DebateVision Site.");
const runtime=["index.html","robots.txt","sitemap.xml","google695b5e4e2d1ddee5.html","website","assets","data/generated","data/maps"];
execFileSync("git",["diff","--exit-code","HEAD","--",...runtime],{cwd:root});
const commit=execFileSync("git",["rev-parse","HEAD"],{cwd:root}).toString().trim();
const files=execFileSync("git",["ls-files","-z","--",...runtime],{cwd:root}).toString().split("\0").filter(Boolean);
for(const file of files) {
  const destination=path.resolve(target,file);
  if(!destination.startsWith(target+path.sep)) throw new Error("Runtime path escapes the selected checkout.");
  mkdirSync(path.dirname(destination),{recursive:true});
  copyFileSync(path.join(root,file),destination);
}
const releasePath=path.join(target,"release.json");
const release=JSON.parse(readFileSync(releasePath,"utf8"));
writeFileSync(releasePath,JSON.stringify({...release,audience:"public",source_commit:commit},null,2)+"\n");
console.log(`Exported ${files.length} tracked runtime files from ${commit}; Site identity and hosting configuration preserved.`);
