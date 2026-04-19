```react
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { 
  LayoutDashboard, Users, Bus, HeartPulse, Coffee, Printer,
  CheckCircle2, XCircle, ChevronRight, Flame, Droplet, Leaf, Trash2, Save, 
  Calendar, Car, Thermometer, Gauge, Cake, Award, CloudDownload, 
  Check, AlertCircle, RotateCcw, Star, FileText, Loader2, Sparkles, 
  Heart, GripVertical, BookOpen, UserCircle, Activity, Wind, Clock, Plus, ArrowUp, ArrowDown
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, onSnapshot, doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';

// ==========================================
// 1. Firebase Initialization
// ==========================================
let firebaseConfig = {};
try {
  if (typeof __firebase_config !== 'undefined') firebaseConfig = JSON.parse(__firebase_config);
} catch (e) { console.error("Firebase config parse error", e); }

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

// ==========================================
// 2. Data Utilities & Mock Data
// ==========================================
const lastNames = ["佐藤", "鈴木", "高橋", "田中", "伊藤", "渡辺", "山本", "中村", "小林", "加藤", "吉田", "山田", "佐々木", "山口", "松本"];
const medicalConditions = ["高血圧症", "2型糖尿病", "変形性膝関節症", "骨粗鬆症", "虚血性心疾患", "脳梗塞後遺症", "白内障"];
const days = ["月", "火", "水", "木", "金"];
const slots = ["AM", "PM"];

const generateFixedUsers = () => {
  const users = [];
  let globalCount = 0;
  const currentMonth = new Date().getMonth() + 1;

  days.forEach((day) => {
    slots.forEach((slot) => {
      for (let i = 0; i < 8; i++) {
        users.push({
          id: `U-${day}-${slot}-${i + 1}`,
          name: `${lastNames[globalCount % lastNames.length]} 様`,
          scheduleDay: day,
          scheduleSlot: slot,
          carGroup: i < 4 ? "1号車" : "2号車",
          birthMonth: (i < 2) ? currentMonth : (globalCount % 12) + 1,
          birthDay: (globalCount % 28) + 1,
          careLevel: `要介護${(i % 5) + 1}`,
          medicalCondition: medicalConditions[(globalCount + i) % medicalConditions.length],
          defaultOrder: i
        });
        globalCount++;
      }
    });
  });
  return users;
};

const ALL_USERS = generateFixedUsers();
const getTodayString = () => new Date().toISOString().split('T')[0];
const getDayOfWeekJp = (dateStr) => ["日", "月", "火", "水", "木", "金", "土"][new Date(dateStr).getDay()];

// ==========================================
// 3. Shared UI Components
// ==========================================
const StatusToast = ({ statusMsg }) => {
  if (!statusMsg.text) return null;
  return (
    <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[100] animate-fade-in-up pointer-events-none">
      <div className={`px-6 py-3.5 rounded-full shadow-2xl flex items-center space-x-3 text-sm font-black border backdrop-blur-xl ${
        statusMsg.type === 'error' ? 'bg-rose-600/95 text-white border-rose-500' : 'bg-stone-900/95 text-white border-stone-700'
      }`}>
        {statusMsg.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} className="text-emerald-400" />}
        <span>{statusMsg.text}</span>
      </div>
    </div>
  );
};

const CircularProgress = ({ value, max = 100, color, icon: Icon, label }) => {
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const percent = Math.min(Math.max(value, 0), max) / max;
  const strokeDashoffset = circumference - percent * circumference;

  const colors = {
    indigo: 'text-indigo-500 stroke-indigo-500',
    emerald: 'text-emerald-500 stroke-emerald-500',
    blue: 'text-blue-500 stroke-blue-500',
  };

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-24 h-24 flex items-center justify-center">
        <svg className="transform -rotate-90 w-full h-full" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r={radius} className="stroke-stone-100" strokeWidth="8" fill="none" />
          <circle cx="50" cy="50" r={radius} className={`${colors[color].split(' ')[1]} transition-all duration-1000 ease-out`} strokeWidth="8" fill="none" strokeDasharray={circumference} strokeDashoffset={strokeDashoffset} strokeLinecap="round" />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <Icon size={18} className={`${colors[color].split(' ')[0]} mb-0.5 opacity-80`} />
          <span className="font-black text-lg text-stone-800 leading-none">{Math.round(percent * 100)}%</span>
        </div>
      </div>
      <span className="text-[10px] font-black text-stone-500 mt-2 tracking-widest">{label}</span>
    </div>
  );
};

const PreviewWrapper = ({ children, width, height }) => {
  const containerRef = useRef(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      for (let entry of entries) setScale(entry.contentRect.width / width);
    });
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [width]);
  return (
    <div ref={containerRef} className="w-full bg-stone-200/50 p-2 sm:p-6 rounded-[2rem] shadow-inner flex justify-center items-start overflow-hidden no-print border border-stone-200">
      <div className="relative" style={{ width: `${width * scale}px`, height: `${height * scale}px` }}>
        <div className="absolute top-0 left-0 origin-top-left bg-white shadow-2xl rounded-sm overflow-hidden" style={{ transform: `scale(${scale})`, width: `${width}px`, height: `${height}px` }}>
          {children}
        </div>
      </div>
    </div>
  );
};

const OffscreenCapture = ({ id, children }) => (
  <div style={{ position: 'fixed', top: 0, left: '-9999px', zIndex: -9999 }}>
    <div id={id} style={{ opacity: 1 }}>{children}</div>
  </div>
);

// --- Content Templates for PDF ---

// 連絡帳 (Daily Report) - A5 Landscape (794x559 px)
const DailyReportContent = ({ user, record, dateStr }) => (
  <div className="bg-white text-stone-900 font-sans box-border relative flex flex-col p-8" style={{ width: '794px', height: '559px' }}>
    <div className="border-b-[3px] border-indigo-900 pb-3 mb-4 flex justify-between items-end shrink-0">
      <div>
        <h2 className="text-2xl font-black tracking-widest text-indigo-900 mb-1">デイサービス連絡帳</h2>
        <p className="text-sm font-bold text-stone-500">{dateStr.replace(/-/g, '/')} ご利用分</p>
      </div>
      <p className="text-2xl font-black">{user.name}</p>
    </div>

    <div className="flex flex-1 space-x-6 min-h-0">
      {/* Left Column: Vitals */}
      <div className="w-[45%] flex flex-col space-y-4 h-full">
        <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200 flex-1 overflow-hidden flex flex-col">
          <h3 className="text-sm font-black text-indigo-900 mb-2 flex items-center"><Activity className="mr-1" size={16} /> 本日のご様子・バイタル</h3>
          <div className="overflow-y-auto flex-1 bg-white rounded-xl border border-stone-100">
            <table className="w-full text-left text-[11px] border-collapse">
              <thead>
                <tr className="bg-stone-100/50 text-stone-500">
                  <th className="p-2 font-black border-b border-stone-100">時間</th>
                  <th className="p-2 font-black border-b border-stone-100">体温</th>
                  <th className="p-2 font-black border-b border-stone-100">血圧</th>
                  <th className="p-2 font-black border-b border-stone-100">脈/SpO2</th>
                </tr>
              </thead>
              <tbody>
                {(record.vitals || []).length === 0 ? (
                  <tr><td colSpan="4" className="p-4 text-center text-stone-400 font-bold">記録がありません</td></tr>
                ) : (
                  (record.vitals || []).map((v, i) => (
                    <tr key={i} className="border-b border-stone-50 last:border-0">
                      <td className="p-2 font-black text-stone-700">{v.time || '--:--'}</td>
                      <td className="p-2 font-bold">{v.bt ? `${v.bt}℃` : '-'}</td>
                      <td className="p-2 font-bold">{v.bp_s ? `${v.bp_s}/${v.bp_d}` : '-'}</td>
                      <td className="p-2 font-bold">{v.pulse || '-'}/{v.spo2 ? `${v.spo2}%` : '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
        <div className="border-2 border-dashed border-stone-300 rounded-2xl p-4 h-24 shrink-0 relative bg-white">
          <h3 className="text-sm font-black text-stone-500 mb-1">ご家庭からの連絡欄</h3>
        </div>
      </div>

      {/* Right Column: Note */}
      <div className="w-[55%] bg-blue-50/40 rounded-2xl p-4 border border-blue-100 flex flex-col h-full">
        <h3 className="text-sm font-black text-blue-900 mb-2 flex items-center"><BookOpen className="mr-1" size={16} /> 施設からの連絡事項</h3>
        <div className="flex-1 bg-white rounded-xl p-5 text-sm leading-relaxed text-stone-700 whitespace-pre-wrap border border-stone-100 overflow-hidden shadow-inner">
          {record.note || '本日は落ち着いてお過ごしでした。'}
        </div>
      </div>
    </div>

    <div className="text-right mt-3 text-sm font-bold text-stone-400 shrink-0">デイサービス 虹</div>
  </div>
);

// 皆勤賞
const AwardCertificateContent = ({ user, period }) => (
  <div className="bg-[#fffdfa] text-[#2d1e12] font-serif box-border relative flex flex-col items-center justify-center" style={{ width: '1123px', height: '794px', border: '24px double #d4af37', padding: '48px' }}>
    <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-16">
      <div className="relative mb-12">
        <Star className="text-[#d4af37]" style={{ width: 90, height: 90 }} fill="currentColor" />
        <div className="absolute inset-0 flex items-center justify-center"><Award className="text-white" style={{ width: 36, height: 36 }} /></div>
      </div>
      <h2 className="text-[4.5rem] font-black mb-16 tracking-[2rem] text-[#2d1e12] ml-[2rem]">皆勤賞</h2>
      <div className="space-y-8 mb-16 w-full">
        <p className="text-[3.5rem] font-black border-b-[4px] border-[#2d1e12] pb-6 inline-block px-16 italic">{user.name}</p>
        <p className="text-2xl font-bold text-[#8b6508] tracking-widest">対象期間：{period}</p>
      </div>
      <p className="font-bold text-3xl leading-[2.5] text-[#3e2a18] text-center tracking-wide">
        あなたは上記期間中、一日も欠かすことなく<br/>デイサービス虹へ笑顔で通われました。<br/>その素晴らしい意欲とご健康を讃え、<br/>ここに深甚なる敬意を表し、これを表彰します。
      </p>
      <div className="mt-28 flex justify-between items-end w-full px-16">
        <div className="text-left"><p className="text-[#8b6508] text-xl font-bold">令和{new Date().getFullYear() - 2018}年 {new Date().getMonth() + 1}月 吉日</p></div>
        <div className="text-right"><p className="text-[2.2rem] font-black tracking-tight">デイサービス 虹 職員一同</p></div>
      </div>
    </div>
  </div>
);

const BIRTHDAY_MESSAGES = [
  "つつがなくお誕生日を迎えられましたこと\n心よりお慶び申し上げます。\n\nこれからも笑顔あふれる健やかな日々でありますよう\nスタッフ一同、お祈りいたしております。",
  "お誕生日おめでとうございます！\n\nいつも素敵な笑顔で私たちを\n元気づけてくださりありがとうございます。\nこれからも一緒に楽しい時間を過ごしましょう。",
  "お誕生日おめでとうございます。\n\n健康で実り多き素晴らしい一年になりますよう\n心よりお祈り申し上げます。\nこれからもご自身のペースで、元気に通ってくださいね。",
  "Happy Birthday!\nお誕生日おめでとうございます。\n\nいつも優しいお心遣いに感謝しております。\nこの一年が穏やかで幸せに満ちた日々となりますように。",
  "お誕生日を心よりお祝い申し上げます。\n\nこれからもご健康に留意され、\n明るく楽しい毎日をお過ごしください。\n私たちも全力でサポートさせていただきます！"
];

// 誕生カード - 新デザイン & メッセージ個別化
const BirthdayCardContent = ({ user }) => {
  const msgIndex = user.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) % BIRTHDAY_MESSAGES.length;
  const message = BIRTHDAY_MESSAGES[msgIndex];

  return (
    <div className="font-serif box-border relative flex flex-col items-center p-12 overflow-hidden" 
         style={{ width: '794px', height: '1123px', background: 'linear-gradient(135deg, #fff1f2 0%, #fef4f2 50%, #fff7ed 100%)' }}>
      <div className="absolute inset-8 border-4 border-dashed border-rose-300 rounded-[3rem] pointer-events-none"></div>
      <div className="absolute inset-10 border-2 border-rose-200 rounded-[2.5rem] pointer-events-none"></div>
      
      <div className="relative z-10 w-full h-full flex flex-col items-center pt-24 pb-16 px-12">
        <div className="bg-white p-6 rounded-full shadow-xl mb-12 border-4 border-rose-100 flex items-center justify-center">
          <Cake className="text-rose-500" style={{ width: 80, height: 80 }} />
        </div>

        <div className="relative mb-16 flex flex-col items-center text-center">
          <h2 className="text-[4.5rem] font-black tracking-[0.4em] text-rose-800 leading-tight ml-[0.4em] drop-shadow-sm">
            お誕生日
          </h2>
          <h2 className="text-[2.5rem] font-bold tracking-[0.3em] text-rose-500 mt-4 ml-[0.3em]">
            おめでとうございます
          </h2>
        </div>
        
        <div className="mb-16 mt-2 text-center w-full">
          <p className="text-[3.5rem] font-black border-b-4 border-rose-300 pb-6 inline-block px-12 text-stone-800">
            {user.name}
          </p>
        </div>
        
        <div className="bg-white/80 backdrop-blur-sm p-12 rounded-3xl shadow-lg border border-white w-full">
          <p className="font-bold text-[1.8rem] leading-[2.4] text-stone-700 text-center whitespace-pre-wrap">
            {message}
          </p>
        </div>

        <div className="mt-auto w-full flex justify-between items-end px-4">
          <div className="flex items-center space-x-2 text-rose-400">
            <Sparkles style={{ width: 48, height: 48 }} />
            <Sparkles style={{ width: 32, height: 32 }} className="mb-6 opacity-70" />
          </div>
          <div className="text-right">
            <p className="text-[1.5rem] font-bold text-stone-500 mb-4 tracking-widest">
              令和{new Date().getFullYear() - 2018}年 {new Date().getMonth() + 1}月 吉日
            </p>
            <p className="text-[2.5rem] font-black text-rose-700 tracking-widest">デイサービス 虹</p>
          </div>
        </div>
      </div>
    </div>
  );
};

// 月間健康記録
const MonthlyReportContent = ({ user, currentMonth, monthlyData }) => {
  // 月間データで表示するための代表バイタルを取得するヘルパー
  const getTopVital = (record) => {
    if (record.vitals && record.vitals.length > 0) return record.vitals[0];
    return { bt: '', bp_s: '', bp_d: '', pulse: '', spo2: '' };
  };

  return (
    <div className="bg-white text-stone-800 relative box-border" style={{ width: '794px', minHeight: '1123px', padding: '48px' }}>
      <h2 className="text-[2.5rem] font-black text-center mb-4 tracking-widest text-indigo-900">健康記録表</h2>
      <div className="flex justify-between items-end border-b-[6px] border-indigo-900 pb-4 mb-10 mt-10">
        <span className="text-2xl font-bold text-stone-500">{currentMonth.replace('-', '年')}月分</span>
        <span className="text-[2.5rem] font-black">{user.name}</span>
      </div>
      <table className="w-full text-xl border-collapse">
        <thead>
          <tr className="bg-indigo-50 border-b-4 border-indigo-200">
            <th className="p-4 text-left w-1/5">日付</th>
            <th className="p-4 text-center w-1/5">体温</th>
            <th className="p-4 text-center w-1/5">血圧</th>
            <th className="p-4 text-center w-1/5">SpO2/脈</th>
            <th className="p-4 text-left w-auto">特記事項</th>
          </tr>
        </thead>
        <tbody>
          {monthlyData.length === 0 ? (
            <tr><td colSpan="5" className="text-center p-12 text-stone-400 font-bold">今月の記録はありません</td></tr>
          ) : (
            monthlyData.map(r => {
              const parts = r.id.split('_');
              const vital = getTopVital(r);
              return (
                <tr key={r.id} className="border-b-2 border-stone-100">
                  <td className="p-4 font-bold text-stone-700 whitespace-nowrap">{parts[0].slice(8, 10)}日 <span className="text-sm text-stone-400 bg-stone-100 px-2 py-1 rounded ml-1">{parts[1] === 'AM' ? '午前' : '午後'}</span></td>
                  <td className="p-4 text-center font-black">{vital.bt ? `${vital.bt}℃` : '-'}</td>
                  <td className="p-4 text-center font-black">{vital.bp_s ? `${vital.bp_s}/${vital.bp_d}` : '-'}</td>
                  <td className="p-4 text-center text-base">{vital.spo2 ? `${vital.spo2}%` : '-'}<br/><span className="text-sm text-stone-500">{vital.pulse ? `${vital.pulse}bpm` : ''}</span></td>
                  <td className="p-4 text-base text-stone-600 leading-snug">{r.note || '-'}</td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>
      <div className="absolute bottom-12 right-12 text-xl font-bold text-stone-400">デイサービス 虹</div>
    </div>
  );
};

// ==========================================
// 4. Main Views
// ==========================================

const DashboardView = ({ currentDayJp, selectedSlot, todayUsers, transports, records, attendance, selectedDate }) => {
  const presentUsers = todayUsers.filter(u => attendance[`${selectedDate}_${u.id}`]?.status === '出席').length;
  const transportDone = todayUsers.filter(u => transports[`${selectedDate}_${u.id}`]?.status === '完了').length;
  const vitalDone = todayUsers.filter(u => records[`${selectedDate}_${selectedSlot}_${u.id}`]?.vitals?.length > 0).length;
  const noteDone = todayUsers.filter(u => records[`${selectedDate}_${selectedSlot}_${u.id}`]?.note).length;

  const getPercent = (count) => todayUsers.length > 0 ? (count / todayUsers.length) * 100 : 0;

  return (
    <div className="p-4 space-y-6 pb-28 animate-fade-in">
      <div className="bg-gradient-to-br from-indigo-600 via-indigo-700 to-purple-800 p-8 rounded-[2.5rem] text-white shadow-2xl shadow-indigo-200/50 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-5 rounded-full blur-3xl transform translate-x-1/2 -translate-y-1/2"></div>
        <div className="relative z-10">
          <p className="text-indigo-200 text-xs font-black tracking-widest uppercase mb-1">Today's Dashboard</p>
          <h2 className="text-3xl font-black mb-8 leading-tight">{currentDayJp}曜日 {selectedSlot === "AM" ? "午前" : "午後"}の稼働状況</h2>
          <div className="flex items-center justify-between bg-white/10 backdrop-blur-md p-5 rounded-3xl border border-white/20 mb-6">
            <div>
              <p className="text-[10px] font-black opacity-70 mb-1">利用予定</p>
              <p className="text-4xl font-black">{todayUsers.length}<span className="text-sm font-bold opacity-80 ml-1">名</span></p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-black opacity-70 mb-1">現在出席</p>
              <p className="text-4xl font-black text-emerald-400">{presentUsers}<span className="text-sm font-bold opacity-80 ml-1 text-white">名</span></p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white p-6 rounded-[2.5rem] shadow-sm border border-stone-100">
        <h3 className="font-black text-stone-800 mb-6 flex items-center"><Activity className="mr-2 text-indigo-500" size={20} /> 業務進捗</h3>
        <div className="grid grid-cols-3 gap-2">
          <CircularProgress value={getPercent(transportDone)} color="blue" icon={Bus} label="送迎完了" />
          <CircularProgress value={getPercent(vitalDone)} color="emerald" icon={HeartPulse} label="バイタル" />
          <CircularProgress value={getPercent(noteDone)} color="indigo" icon={BookOpen} label="記録記入" />
        </div>
      </div>

      <div className="bg-amber-50 p-6 rounded-[2.5rem] border border-amber-100 flex items-center justify-between">
        <div>
          <h3 className="font-black text-amber-900 mb-1">連絡帳の準備</h3>
          <p className="text-xs text-amber-700 font-bold">全員の記入が完了したら印刷へ進んでください</p>
        </div>
        <Printer className="text-amber-300" size={32} />
      </div>
    </div>
  );
};

const AttendanceView = ({ todayUsers, attendance, selectedDate, saveRecord }) => (
  <div className="p-4 pb-28 animate-fade-in space-y-6">
    <div className="flex items-center space-x-3 mb-4">
      <div className="bg-indigo-600 p-2.5 rounded-2xl text-white shadow-lg shadow-indigo-200"><Users size={20} /></div>
      <h2 className="text-2xl font-black text-stone-800">出欠管理</h2>
    </div>
    <div className="space-y-3">
      {todayUsers.map(u => {
        const status = attendance[`${selectedDate}_${u.id}`]?.status || '未定';
        return (
          <div key={u.id} className={`bg-white p-5 rounded-[2rem] border transition-all duration-300 ${status === '欠席' ? 'opacity-60 bg-stone-50 border-stone-200' : 'border-stone-100 shadow-sm'}`}>
            <div className="flex justify-between items-center">
              <div>
                <div className="flex items-center space-x-2 mb-1">
                  <p className={`font-black text-lg ${status === '欠席' ? 'text-stone-500 line-through' : 'text-stone-800'}`}>{u.name}</p>
                </div>
                <div className="flex space-x-2">
                  <span className="text-[9px] font-black bg-stone-100 px-2 py-0.5 rounded text-stone-500">{u.careLevel}</span>
                  <span className="text-[9px] font-black bg-stone-100 px-2 py-0.5 rounded text-stone-500">{u.carGroup}</span>
                </div>
              </div>
              <div className="flex bg-stone-100 p-1.5 rounded-2xl space-x-1 shadow-inner">
                {['出席', '欠席'].map(s => (
                  <button key={s} onClick={() => saveRecord('niji_attendance', `${selectedDate}_${u.id}`, { status: s, date: selectedDate, userId: u.id })} className={`px-5 py-2.5 rounded-xl text-[10px] font-black transition-all duration-300 ${status === s ? (s === '出席' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200' : 'bg-rose-500 text-white shadow-lg shadow-rose-200') : 'text-stone-400 hover:text-stone-600 hover:bg-stone-200/50'}`}>{s}</button>
                ))}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  </div>
);

// Transport View - ドラッグ改善 & 時間設定追加
const TransportView = ({ todayUsers, transports, selectedDate, selectedSlot, saveRecord }) => {
  const [draggedId, setDraggedId] = useState(null);

  const handleDragStart = (e, userId) => {
    setDraggedId(userId);
    e.dataTransfer.effectAllowed = "move";
  };
  const handleDragOver = (e) => e.preventDefault();
  
  // ドラッグアンドドロップによる挿入
  const handleDrop = (e, targetUserId, carGroup) => {
    e.preventDefault();
    if (!draggedId || draggedId === targetUserId) return;

    const carUsers = todayUsers.filter(u => u.carGroup === carGroup).sort((a, b) => {
      const oA = transports[`${selectedDate}_${a.id}`]?.orderIndex ?? a.defaultOrder;
      const oB = transports[`${selectedDate}_${b.id}`]?.orderIndex ?? b.defaultOrder;
      return oA - oB;
    });

    const draggedIdx = carUsers.findIndex(u => u.id === draggedId);
    const targetIdx = carUsers.findIndex(u => u.id === targetUserId);
    if (draggedIdx === -1 || targetIdx === -1) return;

    const newOrder = [...carUsers];
    const [draggedItem] = newOrder.splice(draggedIdx, 1);
    newOrder.splice(targetIdx, 0, draggedItem); // 対象の位置に挿入

    newOrder.forEach((u, index) => {
      saveRecord('niji_transports', `${selectedDate}_${u.id}`, { orderIndex: index, date: selectedDate, slot: selectedSlot });
    });
    setDraggedId(null);
  };

  // ボタンによる順番の上下移動 (スマホ用)
  const moveItem = (carGroup, userId, direction) => {
    const carUsers = todayUsers.filter(u => u.carGroup === carGroup).sort((a, b) => {
      const oA = transports[`${selectedDate}_${a.id}`]?.orderIndex ?? a.defaultOrder;
      const oB = transports[`${selectedDate}_${b.id}`]?.orderIndex ?? b.defaultOrder;
      return oA - oB;
    });

    const idx = carUsers.findIndex(u => u.id === userId);
    if ((direction === -1 && idx === 0) || (direction === 1 && idx === carUsers.length - 1)) return;

    const newOrder = [...carUsers];
    const targetIdx = idx + direction;
    // Swap elements
    [newOrder[idx], newOrder[targetIdx]] = [newOrder[targetIdx], newOrder[idx]];

    newOrder.forEach((u, index) => {
      saveRecord('niji_transports', `${selectedDate}_${u.id}`, { orderIndex: index, date: selectedDate, slot: selectedSlot });
    });
  };

  return (
    <div className="p-4 pb-28 animate-fade-in space-y-6">
      <div className="flex items-center space-x-3 mb-2">
        <div className="bg-blue-600 p-2.5 rounded-2xl text-white shadow-lg shadow-blue-200"><Bus size={20} /></div>
        <h2 className="text-2xl font-black text-stone-800">送迎ルート管理</h2>
      </div>
      <p className="text-xs text-stone-500 font-bold ml-1 mb-4 flex items-center">
        <GripVertical size={14} className="mr-1"/> 長押しでドラッグ、または↑↓ボタンで順番を変更できます
      </p>

      {["1号車", "2号車"].map(car => {
        const carUsers = todayUsers.filter(u => u.carGroup === car).sort((a, b) => {
          const oA = transports[`${selectedDate}_${a.id}`]?.orderIndex ?? a.defaultOrder;
          const oB = transports[`${selectedDate}_${b.id}`]?.orderIndex ?? b.defaultOrder;
          return oA - oB;
        });

        return (
          <div key={car} className="space-y-3 bg-blue-50/50 p-4 rounded-[2.5rem] border border-blue-100">
            <h3 className="font-black text-blue-900 text-sm flex items-center ml-2"><Car size={18} className="mr-2" />{car} <span className="text-[10px] bg-blue-200 text-blue-800 px-2 py-0.5 rounded-full ml-2">{carUsers.length}名</span></h3>
            
            <div className="space-y-2">
              {carUsers.map((u, idx) => {
                const transportData = transports[`${selectedDate}_${u.id}`] || {};
                const status = transportData.status || '待機';
                const isDragging = draggedId === u.id;
                
                return (
                  <div 
                    key={u.id} 
                    draggable 
                    onDragStart={(e) => handleDragStart(e, u.id)}
                    onDragOver={handleDragOver}
                    onDrop={(e) => handleDrop(e, u.id, car)}
                    className={`bg-white p-4 rounded-[2rem] border transition-all duration-200 flex flex-col justify-between shadow-sm cursor-grab active:cursor-grabbing ${isDragging ? 'opacity-40 scale-95 border-blue-400 bg-blue-50' : 'border-stone-100'} ${status === '完了' ? 'border-blue-200 bg-blue-50/30' : ''}`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center space-x-3">
                        <div className="flex flex-col text-stone-300">
                          <button onClick={() => moveItem(car, u.id, -1)} disabled={idx === 0} className="hover:text-blue-500 disabled:opacity-30"><ArrowUp size={16} /></button>
                          <button onClick={() => moveItem(car, u.id, 1)} disabled={idx === carUsers.length - 1} className="hover:text-blue-500 disabled:opacity-30"><ArrowDown size={16} /></button>
                        </div>
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-xs ${status === '完了' ? 'bg-blue-200 text-blue-700' : 'bg-stone-900 text-white'}`}>{idx + 1}</div>
                        <p className={`font-black text-base ${status === '完了' ? 'text-blue-900' : 'text-stone-800'}`}>{u.name}</p>
                      </div>
                      <button 
                        onClick={() => saveRecord('niji_transports', `${selectedDate}_${u.id}`, { status: status === '完了' ? '待機' : '完了', date: selectedDate, slot: selectedSlot })} 
                        className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all duration-300 flex items-center ${status === '完了' ? 'bg-blue-600 text-white shadow-md shadow-blue-200' : 'bg-stone-100 text-stone-400 hover:bg-stone-200'}`}
                      >
                        {status === '完了' ? <><Check size={14} className="mr-1"/>完了</> : '到着'}
                      </button>
                    </div>

                    <div className="flex items-center space-x-2 pl-11">
                      <Clock size={14} className="text-stone-400" />
                      <span className="text-[10px] font-black text-stone-400">予定時刻:</span>
                      <input 
                        type="time" 
                        value={transportData.time || ''} 
                        onChange={(e) => saveRecord('niji_transports', `${selectedDate}_${u.id}`, { time: e.target.value, date: selectedDate, slot: selectedSlot })}
                        className="bg-stone-50 border border-stone-200 rounded-lg px-2 py-1.5 text-xs font-black text-stone-700 outline-none focus:border-blue-400 transition-colors"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};

// 統合カルテビュー (Care Records) - 複数回バイタル・SpO2対応
const CareRecordView = ({ todayUsers, records, selectedDate, selectedSlot, saveRecord }) => {
  const [sel, setSel] = useState(null);
  const [formData, setFormData] = useState({ vitals: [], note: '' });
  const [activeSubTab, setActiveSubTab] = useState('vital');
  const [newVital, setNewVital] = useState({ time: '', bt: '', bp_s: '', bp_d: '', pulse: '', spo2: '' });

  // 選択された時の初期化
  useEffect(() => {
    if (sel && activeSubTab === 'vital') {
      const now = new Date();
      setNewVital(prev => ({ ...prev, time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}` }));
    }
  }, [sel, activeSubTab]);

  const handleAddVital = () => {
    const newVitalsList = [...(formData.vitals || []), { id: Date.now(), ...newVital }].sort((a, b) => a.time.localeCompare(b.time));
    const newFormData = { ...formData, vitals: newVitalsList };
    setFormData(newFormData);
    saveRecord('niji_records', `${selectedDate}_${selectedSlot}_${sel.id}`, newFormData);
    // 時間以外リセット
    setNewVital({ ...newVital, bt: '', bp_s: '', bp_d: '', pulse: '', spo2: '' });
  };

  const handleRemoveVital = (id) => {
    const newVitalsList = (formData.vitals || []).filter(v => v.id !== id);
    const newFormData = { ...formData, vitals: newVitalsList };
    setFormData(newFormData);
    saveRecord('niji_records', `${selectedDate}_${selectedSlot}_${sel.id}`, newFormData);
  };

  if (sel) return (
    <div className="p-4 max-w-xl mx-auto animate-fade-in pb-28">
      <div className="bg-white rounded-[3rem] shadow-2xl border border-stone-100 overflow-hidden flex flex-col h-[85vh]">
        
        <div className="bg-stone-900 p-6 text-white shrink-0">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] font-black text-emerald-400 bg-emerald-400/20 px-2 py-1 rounded-lg mb-2 inline-block border border-emerald-400/30">統合ケア記録</span>
              <h3 className="text-2xl font-black leading-tight">{sel.name}</h3>
            </div>
            <button onClick={() => setSel(null)} className="text-stone-400 hover:text-white bg-white/10 p-2 rounded-full backdrop-blur-sm"><XCircle size={24} /></button>
          </div>
          
          <div className="flex mt-6 bg-white/10 p-1 rounded-2xl">
            {[
              { id: 'vital', label: 'バイタル', icon: HeartPulse },
              { id: 'note', label: '連絡・特記', icon: BookOpen }
            ].map(t => (
              <button key={t.id} onClick={() => setActiveSubTab(t.id)} className={`flex-1 py-2.5 rounded-[14px] text-xs font-black flex items-center justify-center space-x-1.5 transition-all ${activeSubTab === t.id ? 'bg-white text-stone-900 shadow' : 'text-stone-300'}`}>
                <t.icon size={14} /><span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 bg-stone-50/50">
          {activeSubTab === 'vital' && (
            <div className="space-y-6 animate-fade-in pb-10">
              
              {/* Vitals History List */}
              {(formData.vitals || []).length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-[11px] font-black text-stone-500 uppercase tracking-widest pl-2">本日の記録</h4>
                  {(formData.vitals || []).map((v) => (
                    <div key={v.id} className="bg-white p-4 rounded-2xl border border-stone-100 shadow-sm flex items-center justify-between">
                      <div className="flex items-center space-x-4">
                        <div className="bg-stone-100 text-stone-600 px-3 py-1.5 rounded-xl text-sm font-black flex items-center"><Clock size={14} className="mr-1"/>{v.time}</div>
                        <div className="flex flex-wrap gap-2 text-xs font-bold text-stone-700">
                          {v.bt && <span><span className="text-stone-400 text-[10px] mr-0.5">体温</span>{v.bt}℃</span>}
                          {v.bp_s && <span><span className="text-stone-400 text-[10px] mr-0.5">血圧</span>{v.bp_s}/{v.bp_d}</span>}
                          {v.pulse && <span><span className="text-stone-400 text-[10px] mr-0.5">脈</span>{v.pulse}</span>}
                          {v.spo2 && <span><span className="text-stone-400 text-[10px] mr-0.5">SpO2</span>{v.spo2}%</span>}
                        </div>
                      </div>
                      <button onClick={() => handleRemoveVital(v.id)} className="p-2 text-stone-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-colors"><Trash2 size={16} /></button>
                    </div>
                  ))}
                </div>
              )}

              {/* Add New Vital Form */}
              <div className="bg-emerald-50/50 border border-emerald-100 p-5 rounded-[2.5rem] space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-black text-emerald-700 uppercase tracking-widest flex items-center"><Plus size={14} className="mr-1"/>新規計測</h4>
                  <input type="time" value={newVital.time} onChange={e => setNewVital({...newVital, time: e.target.value})} className="bg-white border border-emerald-200 rounded-xl px-3 py-1.5 text-sm font-black text-emerald-800 outline-none focus:border-emerald-500" />
                </div>
                
                <div className="grid grid-cols-2 gap-3">
                  {[
                    {l:'体温', k:'bt', u:'℃', i:<Thermometer size={14}/>, p: '36.5'}, 
                    {l:'脈拍', k:'pulse', u:'bpm', i:<HeartPulse size={14}/>, p: '70'}, 
                    {l:'血圧(上)', k:'bp_s', u:'mmHg', i:<Gauge size={14}/>, p: '120'}, 
                    {l:'血圧(下)', k:'bp_d', u:'mmHg', i:<Gauge size={14}/>, p: '80'},
                    {l:'SpO2', k:'spo2', u:'%', i:<Wind size={14}/>, p: '98'}
                  ].map(f => (
                    <div key={f.k} className="relative bg-white rounded-2xl border border-stone-100 overflow-hidden">
                      <label className="absolute left-3 top-2 text-[9px] font-black text-stone-400 flex items-center tracking-wider"><span className="mr-1 text-emerald-500">{f.i}</span>{f.l}</label>
                      <input type="number" step={f.k==='bt'?'0.1':'1'} value={newVital[f.k] || ''} placeholder={f.p} onChange={e => setNewVital({...newVital, [f.k]: e.target.value})} className="w-full bg-transparent pt-6 pb-2 px-3 font-black text-lg outline-none focus:bg-emerald-50 transition-colors text-stone-800" />
                      <span className="absolute right-3 bottom-2 text-[9px] font-black text-stone-300">{f.u}</span>
                    </div>
                  ))}
                </div>
                
                <button onClick={handleAddVital} disabled={!newVital.bt && !newVital.bp_s && !newVital.pulse && !newVital.spo2} className="w-full bg-emerald-500 text-white font-black py-4 rounded-2xl shadow-lg shadow-emerald-200 disabled:opacity-50 disabled:shadow-none hover:bg-emerald-600 transition-all flex justify-center items-center">
                  <Plus size={18} className="mr-1" /> 計測結果を追加
                </button>
              </div>

            </div>
          )}

          {activeSubTab === 'note' && (
            <div className="space-y-4 animate-fade-in h-full flex flex-col">
              <div className="bg-blue-50 p-4 rounded-2xl border border-blue-100 flex space-x-3 shrink-0">
                <AlertCircle className="text-blue-500 shrink-0" size={20} />
                <p className="text-xs font-bold text-blue-800 leading-relaxed">ここで入力した内容は「ご家族向けのデイ連絡帳」に印字されます。丁寧な言葉遣いを心がけてください。</p>
              </div>
              <textarea 
                value={formData.note || ''} 
                onChange={e => setFormData({...formData, note: e.target.value})}
                className="flex-1 w-full bg-white border border-stone-200 p-5 rounded-[2rem] font-bold text-sm outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-50 transition-all text-stone-700 resize-none shadow-inner"
                placeholder="本日のご様子、活動内容、気になった点などをご記入ください..."
              />
            </div>
          )}
        </div>

        <div className="p-4 bg-white border-t border-stone-100 shrink-0">
          <button 
            onClick={() => { saveRecord('niji_records', `${selectedDate}_${selectedSlot}_${sel.id}`, formData); setSel(null); }} 
            className="w-full bg-emerald-600 text-white font-black py-5 rounded-[2rem] shadow-xl shadow-emerald-200 hover:bg-emerald-700 active:scale-[0.98] transition-all flex items-center justify-center space-x-2"
          >
            <CheckCircle2 size={20} />
            <span className="text-lg">カルテを閉じて保存</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="p-4 pb-28 space-y-6 animate-fade-in">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center space-x-3">
          <div className="bg-emerald-500 p-2.5 rounded-2xl text-white shadow-lg shadow-emerald-200"><UserCircle size={24} /></div>
          <h2 className="text-2xl font-black text-stone-800">ケア記録</h2>
        </div>
        <span className="bg-emerald-50 text-emerald-700 font-black text-[10px] px-3 py-1.5 rounded-full border border-emerald-100">
          記録済 {Object.keys(records).filter(k => k.startsWith(`${selectedDate}_${selectedSlot}`)).length} / {todayUsers.length}
        </span>
      </div>
      
      <div className="space-y-3">
        {todayUsers.map(u => {
          const rec = records[`${selectedDate}_${selectedSlot}_${u.id}`] || {};
          const isRecorded = Object.keys(rec).length > 0 && ((rec.vitals && rec.vitals.length > 0) || rec.note);
          const latestVital = (rec.vitals && rec.vitals.length > 0) ? rec.vitals[rec.vitals.length - 1] : null;

          return (
            <button key={u.id} onClick={() => { setSel(u); setFormData({ vitals: rec.vitals || [], note: rec.note || '' }); setActiveSubTab('vital'); }} className="w-full bg-white p-5 rounded-[2.5rem] border border-stone-100 flex items-center justify-between shadow-sm hover:shadow-md hover:border-emerald-200 active:scale-[0.99] transition-all group relative overflow-hidden">
              {isRecorded && <div className="absolute left-0 top-0 w-1.5 h-full bg-emerald-400"></div>}
              <div className="flex items-center space-x-4 pl-2">
                <div className={`w-12 h-12 rounded-[1.2rem] flex items-center justify-center transition-colors ${isRecorded ? 'bg-emerald-100 text-emerald-600' : 'bg-stone-100 text-stone-300'}`}>
                  {isRecorded ? <Check size={24} strokeWidth={3} /> : <UserCircle size={24} />}
                </div>
                <div className="text-left">
                  <p className="font-black text-stone-800 text-lg mb-1">{u.name}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {latestVital ? (
                      <>
                        <span className={`text-[9px] font-black px-2 py-0.5 rounded ${latestVital.bt && parseFloat(latestVital.bt)>=37.5 ? 'bg-rose-100 text-rose-700':'bg-stone-50 text-stone-500'}`}>体温: {latestVital.bt||'-'}</span>
                        <span className={`text-[9px] font-black px-2 py-0.5 rounded ${latestVital.bp_s ? 'bg-blue-50 text-blue-700':'bg-stone-50 text-stone-500'}`}>血圧: {latestVital.bp_s ? `${latestVital.bp_s}/${latestVital.bp_d}` : '-'}</span>
                        <span className={`text-[9px] font-black px-2 py-0.5 rounded ${latestVital.spo2 && parseInt(latestVital.spo2)<95 ? 'bg-rose-100 text-rose-700':'bg-emerald-50 text-emerald-700'}`}>SpO2: {latestVital.spo2 ? `${latestVital.spo2}%` : '-'}</span>
                        {rec.vitals.length > 1 && <span className="text-[9px] font-black px-2 py-0.5 rounded bg-stone-100 text-stone-400">他{rec.vitals.length - 1}件</span>}
                      </>
                    ) : (
                      <span className="text-[9px] font-bold text-stone-300">記録未入力</span>
                    )}
                  </div>
                </div>
              </div>
              <ChevronRight size={22} className="text-stone-200 group-hover:text-emerald-500 transition-colors" />
            </button>
          );
        })}
      </div>
    </div>
  );
};

const DRINK_TYPES = ['コーヒー', '紅茶', '緑茶', '梅昆布茶', 'ココア', 'ローズヒップ', 'カルピス'];

const CafeView = ({ todayUsers, drinkOrders, selectedDate, saveRecord, deleteRecord }) => {
  const [viewMode, setViewMode] = useState("master"); 
  const [selectedUser, setSelectedUser] = useState(null);
  const [filter, setFilter] = useState("all");
  const [orderDetail, setOrderDetail] = useState({ type: 'コーヒー', temp: 'ホット', sugar: 'なし', milk: 'なし', note: '' });
  
  const todaysOrders = useMemo(() => drinkOrders.filter(o => o.date === selectedDate), [drinkOrders, selectedDate]);
  const filteredOrders = todaysOrders.filter(o => {
    if (filter === "pending") return !o.isServed;
    if (filter === "served") return o.isServed;
    return true;
  });

  const getDrinkIcon = (type) => {
    switch(type) {
      case 'コーヒー': case '紅茶': case 'ココア': return <Coffee size={24} />;
      case '緑茶': case '梅昆布茶': return <Leaf size={24} />;
      case 'ローズヒップ': return <Heart size={24} />;
      case 'カルピス': return <Droplet size={24} />;
      default: return <Coffee size={24} />;
    }
  };

  if (viewMode === "order" && selectedUser) {
    const needsOptions = orderDetail.type === 'コーヒー' || orderDetail.type === '紅茶';
    return (
      <div className="p-4 pb-28 animate-fade-in max-w-xl mx-auto">
        <div className="bg-white p-8 rounded-[3rem] shadow-2xl border border-stone-100 space-y-8">
          <div className="flex justify-between items-center border-b border-stone-100 pb-4">
            <div>
              <p className="text-[10px] font-black text-amber-600 bg-amber-50 px-2 py-1 rounded-lg inline-block mb-2">新規オーダー</p>
              <h3 className="text-2xl font-black text-stone-800">{selectedUser.name}</h3>
            </div>
            <button onClick={() => setSelectedUser(null)} className="text-stone-300 hover:text-stone-500 bg-stone-50 p-2 rounded-full"><XCircle size={28} /></button>
          </div>
          <div className="space-y-6">
            <div className="space-y-3">
              <label className="text-[10px] font-black text-stone-400 tracking-widest uppercase">Drink Type</label>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {DRINK_TYPES.map(t => (
                  <button key={t} onClick={() => setOrderDetail({...orderDetail, type: t, sugar: 'なし', milk: 'なし'})} className={`py-4 rounded-2xl text-sm font-black border-2 transition-all ${orderDetail.type === t ? 'border-amber-500 bg-amber-50 text-amber-800 shadow-sm' : 'border-stone-100 text-stone-400 bg-white hover:bg-stone-50'}`}>{t}</button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <label className="text-[10px] font-black text-stone-400 tracking-widest uppercase">Temperature</label>
              <div className="grid grid-cols-2 gap-3">
                {['ホット', 'アイス'].map(t => (
                  <button key={t} onClick={() => setOrderDetail({...orderDetail, temp: t})} className={`py-4 rounded-2xl text-sm font-black border-2 transition-all flex items-center justify-center space-x-2 ${orderDetail.temp === t ? (t === 'ホット' ? 'border-rose-500 bg-rose-50 text-rose-700 shadow-sm' : 'border-blue-500 bg-blue-50 text-blue-700 shadow-sm') : 'border-stone-100 text-stone-400 bg-white'}`}>
                    {t === 'ホット' ? <Flame size={16} /> : <Droplet size={16}/>}<span>{t}</span>
                  </button>
                ))}
              </div>
            </div>
            {needsOptions && (
              <div className="grid grid-cols-2 gap-4 bg-stone-50 p-4 rounded-3xl border border-stone-100 animate-fade-in">
                {['sugar', 'milk'].map(opt => (
                  <div key={opt} className="space-y-2">
                    <label className="text-[10px] font-black text-stone-500 text-center block">{opt === 'sugar' ? '砂糖' : 'ミルク'}</label>
                    <div className="flex bg-white p-1 rounded-2xl border border-stone-100">
                      {['なし', 'あり'].map(t => (<button key={t} onClick={() => setOrderDetail({...orderDetail, [opt]: t})} className={`flex-1 py-3 rounded-xl text-xs font-black transition-all ${orderDetail[opt] === t ? 'bg-amber-100 text-amber-900 shadow-sm' : 'text-stone-400'}`}>{t}</button>))}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <input type="text" placeholder="備考 (薄め希望など)" value={orderDetail.note} onChange={e => setOrderDetail({...orderDetail, note: e.target.value})} className="w-full bg-stone-50 border border-stone-200 p-4 rounded-2xl font-bold text-sm outline-none focus:border-amber-400 focus:bg-white transition-all text-stone-700" />
          </div>
          <button onClick={() => {
            saveRecord('niji_drink_orders', `ord_${Date.now()}_${selectedUser.id}`, { userId: selectedUser.id, userName: selectedUser.name, date: selectedDate, isServed: false, ...orderDetail });
            setSelectedUser(null); setViewMode("master");
          }} className="w-full bg-amber-900 text-white font-black py-6 rounded-[2rem] shadow-xl hover:bg-amber-800 active:scale-[0.98] transition-all flex items-center justify-center space-x-3">
            <Coffee size={24} /><span className="text-lg">注文を確定する</span>
          </button>
        </div>
      </div>
    );
  }

  if (viewMode === "order") return (
    <div className="p-4 pb-28 animate-fade-in space-y-4">
      <div className="flex items-center justify-between mb-6 bg-white p-4 rounded-[2rem] shadow-sm border border-stone-100">
        <button onClick={() => setViewMode("master")} className="text-stone-500 font-black text-xs flex items-center bg-stone-50 px-4 py-3 rounded-2xl hover:bg-stone-100 transition-colors"><ChevronRight size={16} className="rotate-180 mr-1" /> 戻る</button>
        <h2 className="text-lg font-black text-stone-800 mr-4">利用者を選択</h2>
      </div>
      <div className="space-y-2">
        {todayUsers.map(u => (
          <button key={u.id} onClick={() => setSelectedUser(u)} className="w-full bg-white p-5 rounded-[2.5rem] border border-stone-100 flex items-center justify-between shadow-sm hover:border-amber-200 active:scale-[0.99] transition-all group">
            <span className="font-black text-stone-800 text-base">{u.name}</span>
            <div className="bg-amber-50 p-3 rounded-2xl group-hover:bg-amber-500 transition-colors"><Coffee size={20} className="text-amber-600 group-hover:text-white" /></div>
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="p-4 pb-28 animate-fade-in space-y-6">
      <div className="bg-gradient-to-br from-amber-700 to-orange-900 p-8 rounded-[2.5rem] text-white shadow-xl shadow-amber-200/50 relative overflow-hidden">
        <Coffee className="absolute -bottom-10 -right-10 opacity-10 rotate-12 text-white" style={{ width: 180, height: 180 }} />
        <div className="relative z-10 flex justify-between items-center">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-amber-300 mb-1">Barista Board</p>
            <h2 className="text-3xl font-black mb-2">カフェ管理</h2>
            <p className="text-amber-100 text-xs font-bold bg-white/10 inline-block px-3 py-1.5 rounded-xl backdrop-blur-sm">
              総注文: {todaysOrders.length}件 / 未提供: {todaysOrders.filter(o => !o.isServed).length}件
            </p>
          </div>
          <button onClick={() => setViewMode("order")} className="bg-white text-amber-900 px-5 py-4 rounded-2xl font-black text-sm shadow-lg active:scale-95 transition-all flex flex-col items-center">
            <Coffee size={20} className="mb-1" /> 新規
          </button>
        </div>
      </div>

      <div className="flex space-x-2 bg-stone-100 p-1.5 rounded-2xl border border-stone-200 shadow-inner">
        {[{ id: "all", label: "すべて" }, { id: "pending", label: "未提供" }, { id: "served", label: "提供済" }].map(f => (
          <button key={f.id} onClick={() => setFilter(f.id)} className={`flex-1 py-3 rounded-xl text-xs font-black transition-all duration-300 ${filter === f.id ? 'bg-white shadow-md text-amber-800' : 'text-stone-400 hover:text-stone-600'}`}>{f.label}</button>
        ))}
      </div>

      <div className="space-y-3">
        {filteredOrders.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-[3rem] border border-stone-100 shadow-sm"><Coffee size={48} className="mx-auto text-stone-200 mb-4" /><p className="text-stone-400 font-bold text-sm">該当するオーダーはありません</p></div>
        ) : (
          filteredOrders.map(order => (
            <div key={order.id} className={`bg-white p-5 rounded-[2.5rem] border transition-all duration-300 flex items-center justify-between relative overflow-hidden ${order.isServed ? 'opacity-60 border-stone-100 bg-stone-50/50' : 'border-stone-100 shadow-sm hover:shadow-md hover:border-amber-200'}`}>
              {order.isServed && <div className="absolute top-0 left-0 w-2 h-full bg-emerald-400"></div>}
              {!order.isServed && <div className="absolute top-0 left-0 w-2 h-full bg-amber-400"></div>}
              <div className="flex items-center space-x-4 pl-3">
                <div className={`p-4 rounded-[1.2rem] shadow-inner ${order.isServed ? 'bg-stone-200 text-stone-500' : 'bg-amber-100 text-amber-700'}`}>{getDrinkIcon(order.type)}</div>
                <div>
                  <div className="flex items-center space-x-2 mb-1">
                    <p className="font-black text-stone-800 text-lg">{order.userName}</p>
                    <span className={`text-[9px] font-black px-2 py-0.5 rounded ${order.temp === 'ホット' ? 'bg-rose-50 text-rose-600' : 'bg-blue-50 text-blue-600'}`}>{order.temp}</span>
                  </div>
                  <div className="flex flex-wrap items-center text-[9px] font-bold text-stone-500 gap-1.5">
                    <span className="bg-stone-100 px-2 py-1 rounded">{order.type}</span>
                    {(order.type === 'コーヒー' || order.type === '紅茶') && <span className="bg-stone-100 px-2 py-1 rounded">糖:{order.sugar} 乳:{order.milk}</span>}
                  </div>
                  {order.note && <p className="text-[10px] text-amber-700 bg-amber-50 px-2 py-1 rounded mt-2 font-bold inline-block border border-amber-100">{order.note}</p>}
                </div>
              </div>
              <div className="flex items-center space-x-2 pl-2">
                <button onClick={() => saveRecord('niji_drink_orders', order.id, { isServed: !order.isServed })} className={`p-4 rounded-2xl transition-all duration-300 ${order.isServed ? 'bg-stone-200 text-stone-500 hover:bg-stone-300' : 'bg-emerald-500 text-white shadow-lg shadow-emerald-200 hover:bg-emerald-600 active:scale-95'}`}><Check size={20} strokeWidth={3} /></button>
                <button onClick={() => deleteRecord('niji_drink_orders', order.id)} className="p-4 rounded-2xl text-stone-300 hover:text-rose-500 hover:bg-rose-50 transition-colors bg-stone-50"><Trash2 size={20} /></button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// 統合印刷センター (Print Center)
const PrintCenterView = ({ todayUsers, records, selectedDate, selectedSlot, handleExportPDF }) => {
  const [activePrintType, setActivePrintType] = useState('daily'); 
  const [selectedUser, setSelectedUser] = useState(null);

  const getTargetUsers = () => {
    switch(activePrintType) {
      case 'daily': return todayUsers;
      case 'monthly': return todayUsers;
      case 'award': return ALL_USERS.slice(0, 5).map(u => ({...u, days: 36})); 
      case 'birthday': return ALL_USERS.filter(u => u.birthMonth === new Date(selectedDate).getMonth() + 1);
      default: return [];
    }
  };

  const getCaptureId = () => `print-capture-${activePrintType}`;
  const getFileName = () => {
    switch(activePrintType) {
      case 'daily': return `${selectedUser?.name}_連絡帳_${selectedDate}.pdf`;
      case 'monthly': return `${selectedUser?.name}_健康記録_${selectedDate.slice(0,7)}.pdf`;
      case 'award': return `${selectedUser?.name}_皆勤賞.pdf`;
      case 'birthday': return `${selectedUser?.name}_誕生日カード.pdf`;
      default: return 'document.pdf';
    }
  };

  const getLayoutConfig = () => {
    switch(activePrintType) {
      case 'award': return { width: 1123, height: 794, ori: 'l', fmt: 'a4' };
      case 'daily': return { width: 794, height: 559, ori: 'l', fmt: 'a5' }; // A5 横
      default: return { width: 794, height: 1123, ori: 'p', fmt: 'a4' };
    }
  };

  if (selectedUser) {
    const rec = records[`${selectedDate}_${selectedSlot}_${selectedUser.id}`] || {};
    const currentMonth = selectedDate.slice(0, 7);
    const monthlyData = Object.values(records).filter(r => r.id.startsWith(currentMonth) && r.id.includes(selectedUser.id)).sort((a,b) => a.id.localeCompare(b.id));
    const layout = getLayoutConfig();

    return (
      <div className="p-4 pb-28 animate-fade-in flex flex-col items-center space-y-6">
        <div className="w-full flex justify-between items-center no-print mb-2">
          <button onClick={() => setSelectedUser(null)} className="flex items-center text-stone-500 font-black text-xs bg-white border border-stone-200 px-4 py-2.5 rounded-xl shadow-sm hover:bg-stone-50"><ChevronRight size={14} className="rotate-180 mr-1" />一覧に戻る</button>
          <span className="text-[10px] font-black text-indigo-600 bg-indigo-50 px-3 py-1.5 rounded-full border border-indigo-200">印刷プレビュー</span>
        </div>
        
        <PreviewWrapper width={layout.width} height={layout.height}>
          {activePrintType === 'daily' && <DailyReportContent user={selectedUser} record={rec} dateStr={selectedDate} />}
          {activePrintType === 'monthly' && <MonthlyReportContent user={selectedUser} currentMonth={currentMonth} monthlyData={monthlyData} />}
          {activePrintType === 'award' && <AwardCertificateContent user={selectedUser} period="2024年1月〜3月" />}
          {activePrintType === 'birthday' && <BirthdayCardContent user={selectedUser} />}
        </PreviewWrapper>

        <OffscreenCapture id={getCaptureId()}>
          {activePrintType === 'daily' && <DailyReportContent user={selectedUser} record={rec} dateStr={selectedDate} />}
          {activePrintType === 'monthly' && <MonthlyReportContent user={selectedUser} currentMonth={currentMonth} monthlyData={monthlyData} />}
          {activePrintType === 'award' && <AwardCertificateContent user={selectedUser} period="2024年1月〜3月" />}
          {activePrintType === 'birthday' && <BirthdayCardContent user={selectedUser} />}
        </OffscreenCapture>

        <div className="w-full max-w-md no-print">
          <button onClick={() => handleExportPDF(getCaptureId(), getFileName(), layout.ori, layout.fmt)} className="w-full bg-indigo-600 text-white font-black py-6 rounded-[2rem] shadow-2xl shadow-indigo-200 flex items-center justify-center space-x-3 hover:bg-indigo-700 transition-all active:scale-95">
            <CloudDownload size={24} /><span className="text-lg">PDFとして保存</span>
          </button>
        </div>
      </div>
    );
  }

  const printMenu = [
    { id: 'daily', label: '本日の連絡帳 (A5横)', icon: BookOpen, desc: 'ご家族へのお便り', color: 'text-indigo-600', bg: 'bg-indigo-50' },
    { id: 'monthly', label: '月間健康記録', icon: FileText, desc: '1ヶ月のバイタル一覧', color: 'text-emerald-600', bg: 'bg-emerald-50' },
    { id: 'award', label: '皆勤賞カード', icon: Award, desc: '欠席なしの利用者へ', color: 'text-amber-600', bg: 'bg-amber-50' },
    { id: 'birthday', label: 'お誕生日カード', icon: Cake, desc: '今月のお誕生日', color: 'text-rose-600', bg: 'bg-rose-50' }
  ];

  const targetList = getTargetUsers();

  return (
    <div className="p-4 pb-28 animate-fade-in space-y-6">
      <div className="bg-gradient-to-br from-slate-700 to-slate-900 p-8 rounded-[2.5rem] text-white shadow-xl relative overflow-hidden">
        <Printer className="absolute -bottom-5 -right-5 opacity-10 rotate-12 text-white" style={{ width: 150, height: 150 }} />
        <div className="relative z-10">
          <p className="text-slate-300 text-xs font-black tracking-widest uppercase mb-1">Print Center</p>
          <h2 className="text-3xl font-black mb-2">出力センター</h2>
          <p className="text-slate-200 text-xs font-bold opacity-90 leading-relaxed">各種レポートやカードのPDF生成を一括管理します。</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {printMenu.map(m => (
          <button key={m.id} onClick={() => setActivePrintType(m.id)} className={`p-4 rounded-[2rem] border transition-all duration-300 flex flex-col items-start text-left ${activePrintType === m.id ? 'bg-white border-indigo-300 shadow-md ring-2 ring-indigo-50' : 'bg-white border-stone-100 shadow-sm hover:bg-stone-50'}`}>
            <div className={`p-3 rounded-2xl mb-3 ${m.bg} ${m.color}`}><m.icon size={24} /></div>
            <p className="font-black text-stone-800 text-sm mb-0.5">{m.label}</p>
            <p className="text-[9px] font-bold text-stone-400">{m.desc}</p>
          </button>
        ))}
      </div>

      <div className="mt-8 space-y-3">
        <h3 className="font-black text-stone-800 ml-2 mb-4 flex items-center">{printMenu.find(m => m.id === activePrintType).label} <span className="text-xs text-stone-400 ml-2 font-bold">出力対象の利用者を選択</span></h3>
        {targetList.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-[3rem] border border-stone-100"><p className="text-stone-400 font-bold text-sm">対象者がいません</p></div>
        ) : (
          targetList.map(u => (
            <button key={u.id} onClick={() => setSelectedUser(u)} className="w-full bg-white p-5 rounded-[2.5rem] border border-stone-100 flex items-center justify-between shadow-sm hover:border-indigo-200 hover:shadow-md transition-all group active:scale-[0.99]">
              <div className="flex items-center space-x-4">
                <div className="w-12 h-12 bg-stone-50 text-stone-400 rounded-2xl flex items-center justify-center group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors duration-300">
                  <Printer size={20} />
                </div>
                <p className="font-black text-stone-800 text-lg">{u.name}</p>
              </div>
              <ChevronRight size={22} className="text-stone-200 group-hover:text-indigo-500 transition-colors" />
            </button>
          ))
        )}
      </div>
    </div>
  );
};


// ==========================================
// 5. Main App Layout
// ==========================================
export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("home");
  const [selectedDate, setSelectedDate] = useState(getTodayString());
  const [selectedSlot, setSelectedSlot] = useState("AM");
  const [statusMsg, setStatusMsg] = useState({ type: '', text: '' });
  const [isSyncing, setIsSyncing] = useState(false);

  // Firestore Data States
  const [transports, setTransports] = useState({});
  const [records, setRecords] = useState({});
  const [drinkOrders, setDrinkOrders] = useState([]);
  const [attendance, setAttendance] = useState({});

  const currentDayJp = useMemo(() => getDayOfWeekJp(selectedDate), [selectedDate]);
  const todayUsers = useMemo(() => ALL_USERS.filter(u => u.scheduleDay === currentDayJp && u.scheduleSlot === selectedSlot), [currentDayJp, selectedSlot]);

  // Load PDF Generation Libraries
  useEffect(() => {
    const loadScript = (id, src) => {
      if (!document.getElementById(id)) {
        const script = document.createElement("script");
        script.id = id; script.src = src; script.async = true;
        document.head.appendChild(script);
      }
    };
    loadScript('html2canvas-script', "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js");
    loadScript('jspdf-script', "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js");
  }, []);

  // One-time Auth Init
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) await signInWithCustomToken(auth, __initial_auth_token);
        else await signInAnonymously(auth);
      } catch (e) { console.error("Auth error", e); }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (u) => { setUser(u); if (u) setLoading(false); });
    return () => unsubscribe();
  }, []);

  // Data Subscription based on Auth User
  useEffect(() => {
    if (!user) return;
    const sub = (colName, setter, isDict = true, customLogic = null) => {
      return onSnapshot(collection(db, 'artifacts', appId, 'public', 'data', colName), (snap) => {
        if (customLogic) customLogic(snap);
        else if (isDict) { const d = {}; snap.docs.forEach(doc => d[doc.id] = { id: doc.id, ...doc.data() }); setter(d); } 
        else setter(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      }, (err) => console.error(err));
    };

    const unsubT = sub('niji_transports', setTransports);
    const unsubR = sub('niji_records', setRecords);
    const unsubA = sub('niji_attendance', setAttendance);
    const unsubD = sub('niji_drink_orders', null, false, (snap) => {
      const data = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setDrinkOrders(data.sort((a,b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0)));
    });

    return () => { unsubT(); unsubR(); unsubA(); unsubD(); };
  }, [user]);

  const showStatus = useCallback((type, text) => {
    setStatusMsg({ type, text });
    setTimeout(() => setStatusMsg({ type: '', text: '' }), 3000);
  }, []);

  const saveRecord = useCallback(async (colName, docId, data) => {
    if (!user) return;
    setIsSyncing(true);
    try {
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', colName, docId), { ...data, updatedAt: serverTimestamp() }, { merge: true });
      showStatus('success', '保存しました');
    } catch (e) { showStatus('error', '保存エラーが発生しました'); }
    setIsSyncing(false);
  }, [showStatus, user]);

  const deleteRecord = useCallback(async (colName, docId) => {
    if (!user) return;
    setIsSyncing(true);
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', colName, docId));
      showStatus('success', '削除しました');
    } catch (e) { showStatus('error', '削除エラーが発生しました'); }
    setIsSyncing(false);
  }, [showStatus, user]);

  const handleExportPDF = useCallback(async (targetId, fileName, orientation = 'p', format = 'a4') => {
    const area = document.getElementById(targetId);
    if (!area || !window.html2canvas || !window.jspdf) { showStatus('error', '準備中です。少し待ってから再度お試しください。'); return; }
    setIsSyncing(true); showStatus('success', 'PDFを作成しています...');
    
    setTimeout(async () => {
      try {
        const canvas = await window.html2canvas(area, { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false });
        const imgData = canvas.toDataURL('image/jpeg', 1.0);
        const pdf = new window.jspdf.jsPDF(orientation, 'mm', format);
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        const imgProps = pdf.getImageProperties(imgData);
        const imgRatio = imgProps.width / imgProps.height;
        
        let drawWidth = pdfWidth, drawHeight = pdfWidth / imgRatio;
        if (drawHeight > pdfHeight) { drawHeight = pdfHeight; drawWidth = pdfHeight * imgRatio; }
        
        pdf.addImage(imgData, 'JPEG', (pdfWidth - drawWidth) / 2, (pdfHeight - drawHeight) / 2, drawWidth, drawHeight);
        pdf.save(fileName);
        showStatus('success', 'PDFを保存しました');
      } catch (e) { showStatus('error', '生成に失敗しました'); }
      finally { setIsSyncing(false); }
    }, 500);
  }, [showStatus]);

  if (loading) {
    return (
      <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#faf9f8', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
        <Loader2 className="animate-spin" style={{ width: 48, height: 48, color: '#4f46e5', marginBottom: 16 }} />
        <h2 style={{ fontSize: '1.25rem', fontWeight: 900, color: '#292524' }}>システムを起動中...</h2>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf9f8] text-stone-800 font-sans pb-safe selection:bg-indigo-200">
      <header className="bg-white/80 backdrop-blur-2xl sticky top-0 z-40 border-b border-stone-200/50 no-print">
        <div className="h-1.5 w-full bg-gradient-to-r from-blue-500 via-indigo-500 to-emerald-500"></div>
        <div className="px-4 py-3 sm:px-5 sm:py-4 flex flex-col space-y-3 sm:space-y-4 max-w-3xl mx-auto">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3 cursor-pointer" onClick={() => setActiveTab('home')}>
              <div className="bg-gradient-to-br from-indigo-500 to-indigo-700 p-2.5 rounded-[1.2rem] text-white shadow-lg shadow-indigo-200"><LayoutDashboard strokeWidth={2.5} style={{ width: 22, height: 22 }} /></div>
              <div>
                <h1 className="font-black text-xl text-stone-800 tracking-tighter leading-none mb-1">デイサービス 虹</h1>
                <p className="text-[9px] font-black text-indigo-500 tracking-widest uppercase">Cloud Care Assist Premium</p>
              </div>
            </div>
            <div className="flex items-center space-x-2 sm:space-x-3">
              {isSyncing && <RotateCcw className="animate-spin text-indigo-500" style={{ width: 16, height: 16 }} />}
              <div className="flex items-center bg-stone-100 rounded-[1.2rem] px-3 py-2 border border-stone-200 shadow-inner">
                <Calendar className="text-stone-400 mr-2" style={{ width: 14, height: 14 }} />
                <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="bg-transparent border-none outline-none font-black text-stone-700 text-sm" />
              </div>
            </div>
          </div>
          <div className="flex bg-stone-100/80 p-1.5 rounded-[1.2rem] border border-stone-200/50 shadow-inner">
            {["AM", "PM"].map(slot => (
              <button key={slot} onClick={() => setSelectedSlot(slot)} className={`flex-1 py-2.5 rounded-[14px] text-xs font-black transition-all duration-300 ${selectedSlot === slot ? "bg-white shadow-md text-indigo-600" : "text-stone-400 hover:text-stone-600"}`}>
                {slot === "AM" ? "午前の部" : "午後の部"}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto min-h-[calc(100vh-180px)]">
        {activeTab === 'home' && <DashboardView currentDayJp={currentDayJp} selectedSlot={selectedSlot} todayUsers={todayUsers} transports={transports} records={records} attendance={attendance} selectedDate={selectedDate} />}
        {activeTab === 'attendance' && <AttendanceView todayUsers={todayUsers} attendance={attendance} selectedDate={selectedDate} saveRecord={saveRecord} />}
        {activeTab === 'transport' && <TransportView todayUsers={todayUsers} transports={transports} selectedDate={selectedDate} selectedSlot={selectedSlot} saveRecord={saveRecord} />}
        {activeTab === 'care' && <CareRecordView todayUsers={todayUsers} records={records} selectedDate={selectedDate} selectedSlot={selectedSlot} saveRecord={saveRecord} />}
        {activeTab === 'cafe' && <CafeView todayUsers={todayUsers} drinkOrders={drinkOrders} selectedDate={selectedDate} saveRecord={saveRecord} deleteRecord={deleteRecord} />}
        {activeTab === 'print' && <PrintCenterView todayUsers={todayUsers} records={records} selectedDate={selectedDate} selectedSlot={selectedSlot} handleExportPDF={handleExportPDF} />}
      </main>

      <div className="fixed bottom-0 w-full bg-white/90 backdrop-blur-3xl border-t border-stone-200/50 z-40 no-print pb-safe">
        <div className="grid grid-cols-6 px-1 py-1 max-w-3xl mx-auto gap-1">
          {[
            { id: 'home', icon: LayoutDashboard, label: 'ホーム', color: 'text-indigo-600' },
            { id: 'attendance', icon: Users, label: '出欠', color: 'text-indigo-600' },
            { id: 'transport', icon: Bus, label: '送迎', color: 'text-blue-600' },
            { id: 'care', icon: HeartPulse, label: 'ケア記録', color: 'text-emerald-600' },
            { id: 'cafe', icon: Coffee, label: 'カフェ', color: 'text-amber-600' },
            { id: 'print', icon: Printer, label: '出力', color: 'text-slate-600' },
          ].map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`flex flex-col items-center py-2.5 rounded-[1.2rem] transition-all duration-300 relative ${activeTab === tab.id ? `bg-stone-50 ${tab.color}` : 'text-stone-400 hover:text-stone-600'}`}>
              {activeTab === tab.id && <div className="absolute top-0 left-1/2 -translate-x-1/2 w-4 h-1 bg-current rounded-b-full"></div>}
              <tab.icon strokeWidth={activeTab === tab.id ? 2.5 : 2} className="mb-1" style={{ width: 20, height: 20 }} />
              <span className="text-[9px] font-black">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      <StatusToast statusMsg={statusMsg} />

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;700;900&family=Noto+Serif+JP:wght@700;900&display=swap');
        body { font-family: 'Noto Sans JP', sans-serif; background-color: #faf9f8; }
        .font-serif { font-family: 'Noto Serif JP', serif; }
        .animate-fade-in { animation: fadeIn 0.3s ease-out; }
        .animate-fade-in-up { animation: fadeInUp 0.3s ease-out forwards; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes fadeInUp { from { opacity: 0; transform: translateY(20px) translateX(-50%); } to { opacity: 1; transform: translateY(0) translateX(-50%); } }
        .pb-safe { padding-bottom: env(safe-area-inset-bottom); }
        ::-webkit-scrollbar { display: none; }
        @media print { .no-print { display: none !important; } }
      `}</style>
    </div>
  );
}


```
