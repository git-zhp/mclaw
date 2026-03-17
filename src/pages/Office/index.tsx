/**
 * Office Page
 * Pixel art virtual office view
 */
import { useTranslation } from 'react-i18next';

export function Office() {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col -m-6 dark:bg-background h-[calc(100vh-2.5rem)] overflow-hidden">
      <div className="w-full max-w-5xl mx-auto flex flex-col h-full p-10 pt-16">
        <div className="flex flex-col md:flex-row md:items-start justify-between mb-6 shrink-0 gap-4">
          <div>
            <h1 className="text-5xl md:text-6xl font-serif text-foreground mb-3 font-normal tracking-tight" style={{ fontFamily: 'Georgia, Cambria, "Times New Roman", Times, serif' }}>
              Office
            </h1>
            <p className="text-[17px] text-foreground/70 font-medium">
              {t('common.comingSoon', 'Coming soon...')}
            </p>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center">
          <div className="text-center text-muted-foreground">
            <div className="text-6xl mb-4">🏢</div>
            <p className="text-lg">{t('common.underConstruction', 'Under construction')}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Office;
