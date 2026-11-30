import type { ThemeConfig } from 'antd';

export const antdTheme: ThemeConfig = {
  token: {
    colorPrimary: '#2d8fd5',
    borderRadius: 4,
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "맑은 고딕", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    fontSize: 13,
  },
  components: {
    Layout: {
      headerBg: '#ffffff',
      siderBg: '#ffffff',
      bodyBg: '#f2f4f7',
    },
    Menu: {
      horizontalItemSelectedColor: '#2d8fd5',
      itemSelectedBg: '#e8f4fc',
      itemSelectedColor: '#1b6ca8',
    },
  },
};
