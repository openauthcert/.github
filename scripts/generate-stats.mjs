import fs from 'node:fs';
import path from 'node:path';
const root = process.argv[2] || 'source';
const read = p => JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const walk = p => fs.readdirSync(p,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(p,e.name)):[path.join(p,e.name)]);
const vendors = read('registry/vendor-registry/vendors.json').vendors;
const real = new Set(vendors.filter(v=>v.example!==true).map(v=>v.id));
const badges = walk(path.join(root,'registry/badge-registry')).filter(p=>p.endsWith('.json')).map(p=>JSON.parse(fs.readFileSync(p,'utf8'))).filter(b=>real.has(b.vendor));
const now = Date.now();
const active = badges.filter(b=>b.status==='certified' && Date.parse(b.expires_at)>now);
const expired = badges.filter(b=>b.status==='expired'||(b.status==='certified'&&Date.parse(b.expires_at)<=now));
const state = read('registry/evidence/probe-state.json');
const outcomes = active.map(b=>state[b.vendor+'/'+b.application+'/'+b.version]?.lastResult || 'unrecorded');
const count = x=>outcomes.filter(y=>y===x).length;
const stats = {registeredVendors:real.size,certifiedProducts:new Set(active.map(b=>b.vendor+'/'+b.application)).size,activeCertifications:active.length,expiredCertifications:expired.length,revokedCertifications:badges.filter(b=>b.status==='revoked').length,pendingCertifications:badges.filter(b=>b.status==='pending').length,verification:{pass:count('pass'),fail:count('fail'),skip:count('skip'),other:outcomes.filter(x=>!['pass','fail','skip'].includes(x)).length}};
fs.mkdirSync('assets',{recursive:true});fs.mkdirSync('data',{recursive:true});
fs.writeFileSync('data/stats.json',JSON.stringify(stats,null,2)+'\n');
function render(title,items,file){
 const rows=items.map(([label,value],i)=>{const x=24+(i%2)*348,y=62+Math.floor(i/2)*78;return '<rect x="'+x+'" y="'+y+'" width="332" height="66" rx="8" fill="#172554"/><text x="'+(x+14)+'" y="'+(y+22)+'" fill="#bfdbfe" font-size="13">'+label+'</text><text x="'+(x+14)+'" y="'+(y+49)+'" fill="#fff" font-size="24" font-weight="bold">'+value+'</text>';}).join('');
 const h=78+Math.ceil(items.length/2)*78;
 fs.writeFileSync(file,'<svg xmlns="http://www.w3.org/2000/svg" width="720" height="'+h+'" viewBox="0 0 720 '+h+'"><rect width="720" height="'+h+'" rx="12" fill="#0f172a"/><g font-family="Arial,sans-serif"><text x="24" y="34" fill="#fff" font-size="20" font-weight="bold">'+title+'</text>'+rows+'</g></svg>\n');
}
render('Certification registry',[['Registered vendors',stats.registeredVendors],['Certified products',stats.certifiedProducts],['Active certifications',stats.activeCertifications],['Expired certifications',stats.expiredCertifications],['Revoked certifications',stats.revokedCertifications],['Pending certifications',stats.pendingCertifications]],'assets/certification-stats.svg');
render('Latest recorded verification outcomes',[['Pass',stats.verification.pass],['Fail',stats.verification.fail],['Skipped',stats.verification.skip],['Other / unrecorded',stats.verification.other]],'assets/verification-stats.svg');
