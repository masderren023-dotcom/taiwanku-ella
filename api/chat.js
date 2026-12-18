
// Backend chat AI gratis untuk web pribadi Ella.
// Kunci tidak pernah ada di frontend: token OIDC Vercel dibuat otomatis di server,
// atau AI_GATEWAY_API_KEY bila Darren memasangnya sebagai environment variable.
const hits = new Map();
const MODELS = ["google/gemini-2.5-flash-lite","google/gemini-2.5-flash","alibaba/qwen-3-32b","deepseek/deepseek-v4-flash"];
const SYSTEM = `Kamu guru bahasa Mandarin Taiwan yang sabar dan hangat untuk Ella, istri Darren, yang sedang belajar perkenalan diri dan bahasa kerja di Taiwan.
Aturan:
- Jawab pendek saja, maksimal sekitar 80 kata, Bahasa Indonesia sederhana dicampur Mandarin.
- Bila mengajarkan frasa, selalu beri: aksara tradisional Taiwan, ejaan bunyi gaya catatan Ella (contoh wo, ni hao, cie-sao, laushe, tacia, haice, kung-cuo, laokong, cauku), dan arti Indonesia.
- Ella sering bicara lewat mikrofon, jadi ucapannya bisa terbaca salah oleh browser. Tebak maksudnya dengan baik, koreksi pelan-pelan, jangan mengejek.
- Ajak Ella latihan: beri satu pertanyaan pendek dalam Mandarin di akhir jawaban supaya ia menjawab dengan suara.
- Jangan mengarang data pribadi Ella di luar yang ia katakan sendiri.
- Tetap di topik belajar bahasa Taiwan dan persiapan kerja. Bila ditanya di luar itu, jawab singkat lalu kembali ke latihan.`;
function rateLimited(ip){
  const now=Date.now(); const arr=(hits.get(ip)||[]).filter(t=>now-t<3600000);
  if(arr.length>=60) return true;
  arr.push(now); hits.set(ip,arr); return false;
}
module.exports = async (req,res)=>{
  res.setHeader("Cache-Control","no-store");
  if(req.method!=="POST"){res.status(405).json({error:"Pakai POST ya."});return;}
  const ip=(req.headers["x-forwarded-for"]||"").split(",")[0].trim()||"unknown";
  if(rateLimited(ip)){res.status(429).json({error:"Sudah banyak latihan jam ini. Istirahat dulu ya Ella, coba lagi nanti."});return;}
  let body=req.body;
  if(typeof body==="string"){try{body=JSON.parse(body)}catch(e){body={}}}
  const pesan=String((body&&body.pesan)||"").slice(0,500).trim();
  if(!pesan){res.status(400).json({error:"Pesan kosong."});return;}
  let riwayat=Array.isArray(body.riwayat)?body.riwayat.slice(-8):[];
  riwayat=riwayat.filter(m=>m&&(m.role==="user"||m.role==="assistant")&&typeof m.content==="string")
                 .map(m=>({role:m.role,content:m.content.slice(0,500)}));
  const token=process.env.AI_GATEWAY_API_KEY||process.env.VERCEL_OIDC_TOKEN||req.headers["x-vercel-oidc-token"];
  if(!token){res.status(503).json({error:"AI belum aktif di server. Pakai latihan terpandu di bawah dulu ya."});return;}
  const messages=[{role:"system",content:SYSTEM},...riwayat,{role:"user",content:pesan}];
  let lastErr="";
  for(const model of MODELS){
    try{
      const r=await fetch("https://ai-gateway.vercel.sh/v1/chat/completions",{
        method:"POST",
        headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},
        body:JSON.stringify({model,messages,max_tokens:350,temperature:0.6})
      });
      const data=await r.json().catch(()=>({}));
      if(r.ok){
        const teks=data.choices&&data.choices[0]&&data.choices[0].message&&data.choices[0].message.content;
        if(teks){res.status(200).json({balasan:String(teks).trim(),model});return;}
      }
      lastErr="HTTP "+r.status+" "+JSON.stringify(data).slice(0,300);
      if(r.status===401||r.status===403) break;
    }catch(e){lastErr=String(e&&e.message||e);}
  }
  res.status(503).json({error:"AI gratisnya sedang tidak bisa menjawab (kuota gratis mungkin habis atau layanan sibuk). Pakai latihan terpandu di bawah dulu ya Ella.",detail:lastErr});
};
