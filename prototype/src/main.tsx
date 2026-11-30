import { App as AntdApp, ConfigProvider } from 'antd';
import 'antd/dist/reset.css';
import koKR from 'antd/locale/ko_KR';
import dayjs from 'dayjs';
import 'dayjs/locale/ko';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { antdTheme } from './app/theme';
import { initDb } from './data/db';
import './styles.css';

dayjs.locale('ko');
void initDb();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfigProvider locale={koKR} theme={antdTheme}>
      <AntdApp>
        <App />
      </AntdApp>
    </ConfigProvider>
  </StrictMode>
);
