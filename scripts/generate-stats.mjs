import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = process.argv[2] || 'source';
const read = p => JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const walk = p => fs.readdirSync(p,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(p,e.name)):[path.join(p,e.name)]);
const vendors = read('registry/vendor-registry/vendors.json').vendors;
const real = new Set(vendors.filter(v=>v.example!==true).map(v=>v.id));
const badges = walk(path.join(root,'registry/badge-registry')).filter(p=>p.endsWith('.json')).map(p=>JSON.parse(fs.readFileSync(p,'utf8'))).filter(b=>real.has(b.vendor));
const now = Date.now();
// Active = certified AND carrying a signature AND unexpired. The signature
// presence check keeps an unsigned (pending-shaped) document from ever
// counting as active even if mislabeled; full cryptographic verification
// stays with the source repo's own validate workflow.
const active = badges.filter(b=>b.status==='certified' && typeof b.digital_signature==='string' && b.digital_signature.length>0 && Date.parse(b.expires_at)>now);
const expired = badges.filter(b=>b.status==='expired'||(b.status==='certified'&&Date.parse(b.expires_at)<=now));
// Probe state lives on the evidence-data BRANCH of the source repo (main
// deliberately carries none); the workflow materializes it when the branch
// exists. Missing file = no checks recorded yet.
let state = {};
try { state = read('registry/evidence/probe-state.json'); } catch { /* not yet recorded */ }
const outcomes = active.map(b=>state[b.vendor+'/'+b.application+'/'+b.version]?.lastResult || 'unrecorded');
const count = x=>outcomes.filter(y=>y===x).length;
const stats = {registeredVendors:real.size,certifiedProducts:new Set(active.map(b=>b.vendor+'/'+b.application)).size,activeCertifications:active.length,expiredCertifications:expired.length,revokedCertifications:badges.filter(b=>b.status==='revoked').length,pendingCertifications:badges.filter(b=>b.status==='pending').length,verification:{pass:count('pass'),fail:count('fail'),skip:count('skip'),other:outcomes.filter(x=>!['pass','fail','skip'].includes(x)).length}};
const registryDate = execFileSync('git',['-C',root,'log','-1','--format=%cI','--','registry/badge-registry','registry/vendor-registry'],{encoding:'utf8'}).trim();
stats.lastRegistryUpdate = registryDate ? registryDate.slice(0,10) : 'Not available';
stats.lastComplianceCheck = Object.entries(state).filter(([key,v])=>real.has(key.split('/')[0]) && v.lastResult!=='skip' && Number.isFinite(Date.parse(v.lastChecked))).map(([,v])=>new Date(v.lastChecked).toISOString()).sort().at(-1)?.slice(0,10) || 'No probe-covered endpoints yet';
const schemas = fs.readdirSync(path.join(root,'specs/badge-spec')).filter(n=>/^schema-v\d+\.json$/.test(n)).sort((a,b)=>Number(a.match(/\d+/)[0])-Number(b.match(/\d+/)[0]));
stats.specificationVersion = String(read('specs/badge-spec/'+schemas.at(-1)).properties.spec_version.const);
fs.mkdirSync('assets',{recursive:true});fs.mkdirSync('data',{recursive:true});
fs.writeFileSync('data/stats.json',JSON.stringify(stats,null,2)+'\n');
function render(title,items,file){
 const rows=items.map(([label,value],i)=>{const x=24+(i%2)*348,y=62+Math.floor(i/2)*78;return '<rect x="'+x+'" y="'+y+'" width="332" height="66" rx="8" fill="#172554"/><text x="'+(x+14)+'" y="'+(y+22)+'" fill="#bfdbfe" font-size="13">'+label+'</text><text x="'+(x+14)+'" y="'+(y+49)+'" fill="#fff" font-size="24" font-weight="bold">'+value+'</text>';}).join('');
 const h=78+Math.ceil(items.length/2)*78;
 fs.writeFileSync(file,'<svg xmlns="http://www.w3.org/2000/svg" width="720" height="'+h+'" viewBox="0 0 720 '+h+'"><rect width="720" height="'+h+'" rx="12" fill="#0f172a"/><g font-family="Arial,sans-serif"><text x="24" y="34" fill="#fff" font-size="20" font-weight="bold">'+title+'</text>'+rows+'</g></svg>\n');
}
render('Certification registry',[['Registered vendors',stats.registeredVendors],['Certified products',stats.certifiedProducts],['Active certifications',stats.activeCertifications],['Expired certifications',stats.expiredCertifications],['Revoked certifications',stats.revokedCertifications],['Pending certifications',stats.pendingCertifications]],'assets/certification-stats.svg');
render('Latest recorded verification outcomes',[['Pass',stats.verification.pass],['Fail',stats.verification.fail],['Skipped',stats.verification.skip],['Other / unrecorded',stats.verification.other]],'assets/verification-stats.svg');
