const { app, BrowserWindow, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, spawnSync } = require('child_process');
const http = require('http');

let backendProc = null;
const PORT = process.env.PORT || '8000';
const LOCAL_URL = `http://127.0.0.1:${PORT}/`;

function findPythonCmd() {
  const candidates = ['py', 'python', 'python3'];
  for (const c of candidates) {
    try {
      const res = spawnSync(c, ['--version']);
      if (res.status === 0) return c;
    } catch (e) {
      // ignore
    }
  }
  return null;
}

function waitForServer(url, timeoutMs = 30000, interval = 300) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    (function check() {
      http.get(url, (res) => {
        res.resume();
        resolve();
      }).on('error', (err) => {
        if (Date.now() - start > timeoutMs) return reject(new Error('timeout waiting for backend'));
        setTimeout(check, interval);
      });
    })();
  });
}

function startBackend() {
  return new Promise((resolve, reject) => {
    const resourcesPath = process.resourcesPath || path.resolve(__dirname);
    const packagedExe = path.join(resourcesPath, 'server', 'server.exe');
    const packagedPy = path.join(resourcesPath, 'server', 'server.py');
    const devPy = path.resolve(__dirname, '..', 'backend', 'server.py');

    let cmd = null;
    let args = [];
    let cwd = null;

    if (fs.existsSync(packagedExe)) {
      cmd = packagedExe;
      cwd = path.dirname(packagedExe);
    } else if (fs.existsSync(packagedPy)) {
      const py = findPythonCmd();
      if (!py) return reject(new Error('No Python interpreter found for packaged server.py')); 
      cmd = py;
      args = [packagedPy];
      cwd = path.dirname(packagedPy);
    } else if (fs.existsSync(devPy)) {
      const py = findPythonCmd();
      if (!py) return reject(new Error('No Python interpreter found to run server.py. Install Python or build server.exe.'));
      cmd = py;
      args = [devPy];
      cwd = path.dirname(devPy);
    } else {
      return reject(new Error('No server executable or script found in resources or ../app/backend'));
    }

    console.log('Starting backend:', cmd, args.join(' '));
    backendProc = spawn(cmd, args, { cwd, env: Object.assign({}, process.env, { PORT: PORT, HOST: '0.0.0.0' }), stdio: ['ignore', 'pipe', 'pipe'] });

    backendProc.stdout.on('data', (d) => console.log('[backend]', d.toString()));
    backendProc.stderr.on('data', (d) => console.error('[backend]', d.toString()));
    backendProc.on('exit', (code) => console.log('backend exited', code));

    // wait for health endpoint
    waitForServer(`${LOCAL_URL}api/health`, 30000, 300).then(resolve).catch((err) => {
      reject(err);
    });
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    }
  });
  win.loadURL(LOCAL_URL);
}

app.whenReady().then(async () => {
  try {
    await startBackend();
    createWindow();
  } catch (e) {
    dialog.showErrorBox('Failed to start backend', String(e));
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (backendProc && !backendProc.killed) {
    try { backendProc.kill(); } catch (e) { }
  }
});

process.on('exit', () => {
  if (backendProc && !backendProc.killed) {
    try { backendProc.kill(); } catch (e) { }
  }
});
