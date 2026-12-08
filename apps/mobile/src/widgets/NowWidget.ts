import { noWidget, type NowWidgetProps } from './types';

// Sul web non esistono widget; su iOS e Android valgono NowWidget.ios.tsx e NowWidget.android.tsx.
export default noWidget<NowWidgetProps>();
