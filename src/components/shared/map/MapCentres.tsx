'use client';

import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';

import TabShuttle, { TabItem, useLiveTab } from '../tabShuttle/TabShuttle';

// Leaflet needs the browser, so the map is client-only
const DynamicMapCenter = dynamic(() => import('./MapCenter'), { ssr: false });

export const MAP_CENTRE_TAB_IDS = ['SearchCentre', 'SellCentre'] as const;
export type MapCentreTabId = typeof MAP_CENTRE_TAB_IDS[number];

const ENTRY_TYPE_BY_TAB: Record<MapCentreTabId, 'search' | 'sell'> = {
  SearchCentre: 'search',
  SellCentre: 'sell',
};

interface MapCentresProps {
  /** Tab pre-selected on entry: SearchCentre from the sidebar menu, SellCentre from Seller Admin. */
  liveTab: MapCentreTabId;
  locale: string;
}

const MapCentres = ({ liveTab, locale }: MapCentresProps) => {
  const t = useTranslations();
  const [selectedTab, setSelectedTab] = useLiveTab<MapCentreTabId>(MAP_CENTRE_TAB_IDS, liveTab);

  const tabs: TabItem[] = [
    { id: 'SearchCentre', label: t('SHARED.MAP_CENTER.TABS.SEARCH_CENTER') },
    { id: 'SellCentre',   label: t('SHARED.MAP_CENTER.TABS.SELL_CENTER') },
  ];

  return (
    // Keyed by tab so switching tabs reloads that centre and drops any unsaved map move
    <DynamicMapCenter
      key={selectedTab}
      entryType={ENTRY_TYPE_BY_TAB[selectedTab]}
      locale={locale}
      header={
        <TabShuttle
          pageTitle={t('SHARED.MAP_CENTER.PAGE_TITLE')}
          tabs={tabs}
          selectedTabId={selectedTab}
          onTabChange={(id) => setSelectedTab(id as MapCentreTabId)}
        />
      }
    />
  );
};

export default MapCentres;
