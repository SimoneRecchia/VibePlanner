import { Card, Screen, Section, Txt, useModule, type ModuleScreen } from '@vibeplanner/core';

function Point(props: { title: string; text: string }) {
  return (
    <Card>
      <Txt variant="h3">{props.title}</Txt>
      <Txt muted>{props.text}</Txt>
    </Card>
  );
}

/** Spiega i criteri con cui vengono ordinati gli impegni e da dove vengono. */
export const GuideScreen: ModuleScreen = () => {
  const ctx = useModule();
  const g = (key: string) => ctx.t(`guide.${key}`);
  return (
    <Screen title={g('title')}>
      <Txt>{g('intro')}</Txt>
      <Section title={g('howTitle')}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Point key={n} title={g(`how${n}Title`)} text={g(`how${n}`)} />
        ))}
      </Section>
      <Section title={g('methodsTitle')}>
        {[1, 2, 3, 4].map((n) => (
          <Point key={n} title={g(`m${n}Title`)} text={g(`m${n}`)} />
        ))}
      </Section>
      <Section title={g('sourcesTitle')}>
        <Txt variant="small" muted>
          {g('sources')}
        </Txt>
        <Txt variant="small" muted>
          {g('disclaimer')}
        </Txt>
      </Section>
    </Screen>
  );
};
