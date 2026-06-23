import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import Dashboard from './pages/Dashboard.jsx';
import Providers from './pages/Providers.jsx';
import ProxyMode from './pages/ProxyMode.jsx';
import Budget from './pages/Budget.jsx';
import UsageLogs from './pages/UsageLogs.jsx';
import Settings from './pages/Settings.jsx';

const navigation = [
  { path: '/', label: '首页', icon: '⌂' },
  { path: '/providers', label: '平台管理', icon: '◇' },
  { path: '/proxy', label: '本地代理', icon: '⇄' },
  { path: '/budget', label: '预算提醒', icon: '◔' },
  { path: '/logs', label: '用量日志', icon: '≡' },
  { path: '/settings', label: '设置', icon: '⚙' },
];

function App() {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">T</span>
          <span>
            <strong>TokenHub</strong>
            <small>AI API 油表</small>
          </span>
        </div>

        <nav className="navigation" aria-label="主导航">
          <p className="nav-label">工作台</p>
          {navigation.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <span className="pulse-dot" aria-hidden="true" />
          <span><strong>本地模式</strong><small>数据仅保存在此设备</small></span>
        </div>
      </aside>

      <main className="main-content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/providers" element={<Providers />} />
          <Route path="/proxy" element={<ProxyMode />} />
          <Route path="/budget" element={<Budget />} />
          <Route path="/logs" element={<UsageLogs />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default App;
