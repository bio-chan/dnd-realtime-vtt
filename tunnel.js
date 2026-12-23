// เปิดโต๊ะให้เพื่อนนอกบ้านเข้าได้ โดยใช้ ssh ที่มากับเครื่องต่อไปหาบริการอุโมงค์ฟรี ไม่ต้องสมัคร ไม่ต้องตั้งค่าเราเตอร์
// คนที่เข้ามาทางนี้จะมาถึงที่พอร์ตแยก (ดู server.js) เซิร์ฟเวอร์จึงรู้เสมอว่าใครมาจากอินเทอร์เน็ต
const { spawn } = require('child_process');
const WAYS = [
    { name: 'localhost.run', args: (p) => ['-o', 'StrictHostKeyChecking=accept-new', '-o', 'ServerAliveInterval=30', '-o', 'ExitOnForwardFailure=yes', '-o', 'ConnectTimeout=12', '-R', `80:127.0.0.1:${p}`, 'nokey@localhost.run'], url: /https:\/\/[a-z0-9-]+\.(?:lhr\.life|lhr\.rocks|localhost\.run)\b/i },
    { name: 'pinggy.io', args: (p) => ['-p', '443', '-o', 'StrictHostKeyChecking=accept-new', '-o', 'ServerAliveInterval=30', '-o', 'ExitOnForwardFailure=yes', '-o', 'ConnectTimeout=12', `-R0:127.0.0.1:${p}`, 'free.pinggy.io'], url: /https:\/\/[a-z0-9.-]+\.pinggy(?:-free)?\.(?:link|io|online)\b/i },
];
module.exports = ({ port, onChange, wait = 25000 }) => {
    const fake = process.env.TUNNEL_CMD ? JSON.parse(process.env.TUNNEL_CMD) : null;      // ใช้ในเทสต์เท่านั้น จะได้ไม่ต่ออินเทอร์เน็ตจริง
    let st = { on: false, state: 'off', url: null, via: null, error: null }, proc = null, want = false, timer = null, tries = 0;
    const set = (d) => { st = { ...st, ...d }; onChange(st); };
    function open(i) {
        const way = WAYS[i]; if (!want) return; if (!way) { want = false; return set({ on: false, state: 'error', url: null, error: 'ต่อออกอินเทอร์เน็ตไม่ได้ ลองใหม่อีกครั้ง หรือใช้ลิงก์ในบ้านไปก่อน' }); }
        set({ on: true, state: 'starting', url: null, via: way.name, error: null }); let done = false, text = ''; const next = () => { if (done) return; done = true; clearTimeout(timer); const live = st.state === 'on'; if (p.exitCode === null) p.kill(); if (proc === p) proc = null; if (!want) return; if (live && tries < 5) { tries++; set({ state: 'starting', url: null }); setTimeout(() => open(i), 1500 * tries); } else open(i + 1); };
        const p = proc = fake ? spawn(fake[0], [...fake.slice(1), String(port), way.name], { windowsHide: true }) : spawn('ssh', way.args(port), { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
        const read = (d) => { text = (text + d).slice(-6000); const m = way.url.exec(text); if (m && st.state !== 'on' && !done) { clearTimeout(timer); tries = 0; set({ state: 'on', url: m[0].toLowerCase() }); } };
        p.stdout?.on('data', read); p.stderr?.on('data', read); p.on('error', next); p.on('exit', next); timer = setTimeout(next, wait);
    }
    const stop = () => { want = false; clearTimeout(timer); const p = proc; proc = null; if (p) p.kill(); if (st.on || st.error) set({ on: false, state: 'off', url: null, via: null, error: null }); };
    process.on('exit', () => proc?.kill());
    return { start() { if (!want) { want = true; tries = 0; open(0); } return st; }, stop, get state() { return st; } };
};
