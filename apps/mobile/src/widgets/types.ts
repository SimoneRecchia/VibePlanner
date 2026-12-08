/** Dati mostrati dai widget: testi già pronti, perché il widget non può leggere l'archivio dell'app. */
export interface NowWidgetProps {
  title: string;
  empty: string;
  items: { title: string; reason: string; tone: string }[];
}

export interface LevelsWidgetProps {
  title: string;
  empty: string;
  items: { label: string; value: string; fraction: number; tone: string }[];
}

/** Quello che l'app usa di un widget, uguale su tutte le piattaforme. */
export interface WidgetHandle<P> {
  updateSnapshot(props: P): void;
  updateTimeline(entries: { date: Date; props: P }[]): void;
}

export const noWidget = <P,>(): WidgetHandle<P> => ({ updateSnapshot() {}, updateTimeline() {} });
