/* Additive metadata only. Never mutate EVS, question content, XP or unlock flags. */
const fs=require('node:fs'),vm=require('node:vm');
const s=fs.readFileSync('static/js/app.js','utf8'),ctx={};vm.createContext(ctx);
vm.runInContext(s.slice(s.indexOf('const CATS ='),s.indexOf('var xp=120'))+';globalThis.events=EVS;',ctx);
const start=s.indexOf('const YT_VIDEOS =');
vm.runInContext(s.slice(start,s.indexOf('};',start)+2)+';globalThis.videos=YT_VIDEOS;',ctx);
const names=[
 ['founding','Thời dựng nước','Văn Lang, Âu Lạc','Khoảng TK VII TCN – 179 TCN','Khám phá nguồn cội, làng ruộng nước và những di sản đầu tiên.'],
 ['resistance','Thời Bắc thuộc','Và chống Bắc thuộc','179 TCN – 938','Tìm hiểu tinh thần tự chủ qua những cuộc khởi nghĩa.'],
 ['early-kings','Thời Ngô – Đinh – Tiền Lê','Buổi đầu tự chủ','938 – 1009','Theo dấu các vương triều đầu thời độc lập.'],
 ['ly-tran-ho','Thời Lý – Trần – Hồ','Văn hiến Đại Việt','1009 – 1407','Kinh đô, văn hóa, học tập và những lần giữ nước.'],
 ['lam-son','Minh thuộc và khởi nghĩa Lam Sơn','Đường về độc lập','1407 – 1427','Từ núi rừng Lam Sơn đến ngày giành lại độc lập.'],
 ['early-le','Thời Lê sơ','Học tập và dựng xây','1428 – 1527','Văn chương, khoa cử và tổ chức đất nước.'],
 ['early-modern','Mạc, Lê Trung Hưng, Trịnh – Nguyễn, Tây Sơn','Giao thoa và chuyển mình','1527 – 1802','Tìm hiểu đời sống, phố thị và những biến chuyển lớn.'],
 ['nguyen','Triều Nguyễn trước khi Pháp xâm lược','Dấu ấn cố đô','1802 – 1858','Khám phá kiến trúc và văn hóa cung đình Huế.'],
 ['independence','Chống thực dân Pháp và giành độc lập','Khát vọng tự do','1858 – 1945','Sách báo và những phong trào yêu nước.'],
 ['1945-1954','Kháng chiến chống thực dân Pháp','Chung sức giữ nước','1945 – 1954','Đời sống hậu phương, ký ức và di tích lịch sử.'],
 ['1954-1975','Kháng chiến chống Mỹ, cứu nước','Niềm tin hòa bình','1954 – 1975','Tìm hiểu hậu phương và khát vọng hòa bình.'],
 ['renewal','Việt Nam thống nhất, đổi mới và phát triển','Cùng viết tiếp tương lai','1975 – nay','Thành phố, trường học, công nghệ và cộng đồng.']
];
const chapters=names.map(([id,title,subtitle,dateLabel,description],i)=>({id,title,subtitle,dateLabel,description,number:i+1,coverAsset:`chapters/${String(i+1).padStart(2,'0')}.webp`,sourceRefs:['curriculum','periods'],groups:i===0?[['origins','Nguồn cội'],['van-lang','Văn Lang'],['au-lac','Âu Lạc']]:[['history','Sự kiện']],note:i===0?'Không gán năm xác định cho huyền sử. Mốc 208 TCN hoặc 179 TCN về Âu Lạc cần đối chiếu theo ấn bản; đây là quy ước phân chương.':i===2?'938 là mốc Bạch Đằng; nhà Ngô thành lập năm 939.':i===6?'Các chính quyền và triều đại có thời gian chồng lấn; nhóm chương là cách tổ chức học tập.':''}));
const groups={
 'founding/origins':['laclong','m_trungquoc'],
 'founding/van-lang':['m_hungvuong','autien','sontinhts','m_chunong','m_giongphu','m_ongdong'],
 'founding/au-lac':['andvuong','m_coloa','m_nothanbao','m_trongthu','m_mychau','m_tuongda','m_rua'],
 'resistance/history':['haiba','b_trungvu','b_trieuhoa','b_lynam','b_khuchua'],
 'early-kings/history':['bachang','b_ngoquyen2','dinhtien','dinh968','b_ledai','d_tienle'],
 'ly-tran-ho/history':['ly1009','tran1226','b_lythuong','b_trandao','b_hatitran','battlock2','battlock3'],
 'lam-son/history':['b_lamson','b_chilang'],
 'early-le/history':['le1428'],
 'early-modern/history':['d_macmac','d_tayon','battlock1'],
 'nguyen/history':['d_nguyen','dynlock1'],
 'independence/history':['d_phapthuan'],
 '1945-1954/history':['d_cachtang']
};
const overrides={m_hungvuong:['Huyền sử','Chưa rõ niên đại'],m_coloa:['Ghi chép lịch sử','Khoảng TK III – II TCN'],m_ongdong:['Di sản văn hóa','Khoảng 500 TCN – 100'],m_tuongda:['Ghi chép lịch sử','Khoảng TK III – II TCN']};
const artIds=['laclong','autien','sontinhts','andvuong','m_trongthu','m_chunong','m_hungvuong','m_giongphu','m_cholua','m_maiden','m_trungquoc','m_phongtho','m_coloa','m_nothanbao','m_mychau','m_tuongda','m_rua','m_than','m_ongdong','m_bachu','m_phucuc','m_tiensau','m_dragonking','m_jade','m_tamcam','m_thachsamh','m_camrong','m_trongsong','m_honvong','m_cheoleo','mythlock1','mythlock2','mythlock3'];
const historyIds=[
 'bachang','haiba','battlock1','dinhtien','battlock2','battlock3',
 'dinh968','ly1009','dynlock1','tran1226','le1428','b_trungvu',
 'b_trieuhoa','b_lynam','b_khuchua','b_ledai','b_ngoquyen2','b_lythuong',
 'b_trandao','b_hatitran','b_chilang','b_lamson','d_tienle','d_macmac',
 'd_tayon','d_nguyen','d_phapthuan','d_cachtang','kinh-duong-vuong'
];
const events=Object.entries(ctx.events).map(([id,e])=>{
 const location=Object.keys(groups).find(k=>groups[k].includes(id)) || 'culture/folklore';
 const [periodId,groupId]=location.split('/');
 const [contentType,dateLabel]=overrides[id] || [e.cat==='myth'?(periodId==='culture'?'Truyền thuyết':'Huyền sử'):'Ghi chép lịch sử',e.cat==='myth'?'Chưa rõ niên đại':e.yr];
 if(!artIds.includes(id)&&!historyIds.includes(id))throw Error('Missing cover for '+id);
 return {id,legacyId:id,title:e.title,periodId,groupId,dateLabel,datePrecision:e.cat==='myth'&&!overrides[id]?'unknown':'period',contentType,coverAsset:artIds.includes(id)?'event-atlas':'history-atlas',artIndex:Math.max(artIds.indexOf(id),historyIds.indexOf(id)),sourceRefs:id==='laclong'?['dvsk','curriculum']:['legacy','curriculum'],videoId:e.vidUrl||ctx.videos[id]||null,questConfig:id==='laclong'?'adventure/laclong.json':null,status:e.locked?'locked':e.cat==='myth'?'available':'developing',progress:'profile:event_progress:'+id,description:e.story||'Nội dung này đang được phát triển.',goals:id==='laclong'?['Phân biệt lời sách chép, tục truyền và diễn giải.','Kể lại ý nghĩa câu chuyện nguồn cội.','Đối chiếu gia phả và hai nhánh núi – biển.']:['Nhận biết nhân vật và bối cảnh.','Đặt câu hỏi về nguồn và nội dung câu chuyện.'],durationLabel:id==='laclong'?'Phim khoảng 3 phút · học theo nhịp của em':'Thời lượng tùy hoạt động',overlapNote:['le1428','d_nguyen','dynlock1','d_cachtang'].includes(id)?'Nội dung cũ bao quát nhiều giai đoạn; được đặt tại chương mở đầu và giữ nguyên ID, chưa tách điểm thưởng.':''};
});
events.unshift({id:'kinh-duong-vuong',legacyId:null,title:'Kinh Dương Vương',periodId:'founding',groupId:'origins',dateLabel:'Chưa rõ niên đại',datePrecision:'unknown',contentType:'Huyền sử',coverAsset:'history-atlas',artIndex:historyIds.indexOf('kinh-duong-vuong'),sourceRefs:['dvsk'],videoId:null,questConfig:null,status:'developing',progress:null,description:'Nhân vật được chép trong Kỷ Hồng Bàng thị. Nội dung học riêng đang được chuẩn bị; chưa có màn chơi hoặc điểm thưởng.',goals:['Nhận biết mối quan hệ giữa Kinh Dương Vương và Lạc Long Quân theo văn bản.'],durationLabel:'Đang phát triển'});
if(new Set(events.map(e=>e.coverAsset+'-'+e.artIndex)).size!==events.length)throw Error('Duplicate event cover');
const sources={
 curriculum:{title:'Chương trình GDPT 2018 · định hướng học Lịch sử và Địa lí',url:'https://moet.gov.vn/content/tintuc/Lists/News/Attachments/8421/chuong-trinh-tong-the-ctgdpt-2018.pdf',note:'Tài liệu định hướng chương trình; không phải nguồn chứng minh từng truyền thuyết.'},
 dvsk:{title:'Đại Việt sử ký toàn thư · Ngoại kỷ, Quyển I · Kỷ Hồng Bàng thị',note:'Nội Các Quan Bản (1697), bản dịch Viện KHXH Việt Nam, NXB KHXH 1993; bản điện tử 2001 chủ dự án cung cấp. Tờ [1b]–[3a], trang PDF 3–5. Tách chính văn, tục truyền và lời bình. Không phân phối toàn văn bản dịch.'},
 periods:{title:'Quy ước phân chương của chủ dự án',note:'12 giai đoạn theo tài liệu Master Prompt. Niên đại phân chương có thể chồng lấn; không gán niên đại xác định cho huyền sử. Nội dung mới cần rà soát trước khi mở.'},
 legacy:{title:'Nội dung game hiện có',note:'Giữ nguyên câu chuyện và ID để bảo toàn tiến độ. Phần sử liệu chi tiết của sự kiện này đang được rà soát; không coi ảnh minh họa AI là tư liệu lịch sử.'}
};
fs.writeFileSync('static/js/timeline-data.js','/* Generated by scripts/build-timeline.cjs; additive metadata, stable legacy IDs. */\nwindow.TEMPORAL_TIMELINE = '+JSON.stringify({version:1,chapters,events,sources},null,2)+';\n');
console.log(chapters.length+' chapters; '+events.length+' records including '+Object.keys(ctx.events).length+' unchanged legacy IDs.');
