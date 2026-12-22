import { AddCombatantForm } from './components/AddCombatantForm'
import { CampaignBar } from './components/CampaignBar'
import { CharactersPanel } from './components/CharactersPanel'
import { EncounterBar } from './components/EncounterBar'
import { GroupsPanel } from './components/GroupsPanel'
import { InitiativeList } from './components/InitiativeList'
import { PlayersPanel } from './components/PlayersPanel'
import { SpotlightControls } from './components/SpotlightControls'
import { TurnControls } from './components/TurnControls'
import { TurnStyleSwitch } from './components/TurnStyleSwitch'
import { openFightId, openTable } from './domain/app'
import { openCampaign } from './domain/campaigns'
import { useAppState } from './state/useAppState'

export default function App() {
  const { state, dispatch, canUndo } = useAppState()
  const { groups, campaigns, openCampaignId } = state
  const campaign = openCampaign(state)
  const table = openTable(state)
  const { encounter, players, turnStyle } = table
  const spotlight = turnStyle === 'spotlight'
  const Controls = spotlight ? SpotlightControls : TurnControls

  return (
    <div className="app">
      <header className="app__header">
        <h1>Cadence</h1>
        <p className="tagline">Initiative tracker</p>
        <CampaignBar
          campaigns={campaigns}
          openCampaignId={openCampaignId}
          table={table}
          dispatch={dispatch}
        />
      </header>

      <main className="app__main">
        <section className="panel panel--table" aria-labelledby="table-heading">
          <h2 id="table-heading">At the table</h2>
          <PlayersPanel players={players} encounter={encounter} turnStyle={turnStyle} dispatch={dispatch} />
        </section>
        <section className="panel panel--tracker" aria-labelledby="tracker-heading">
          <h2 id="tracker-heading">{spotlight ? 'Spotlight' : 'Initiative'}</h2>
          {campaign && <EncounterBar key={campaign.id} campaign={campaign} dispatch={dispatch} />}
          <TurnStyleSwitch turnStyle={turnStyle} dispatch={dispatch} />
          <Controls encounter={encounter} players={players} canUndo={canUndo} dispatch={dispatch} />
          <InitiativeList encounter={encounter} players={players} turnStyle={turnStyle} dispatch={dispatch} />
        </section>

        <aside className="sidebar">
          {campaign && (
            <section className="panel" aria-labelledby="characters-heading">
              <h2 id="characters-heading">Characters</h2>
              {/* The key gives each campaign its own panel, so a half-filled form can't move to another one. */}
              <CharactersPanel key={campaign.id} campaign={campaign} dispatch={dispatch} />
            </section>
          )}
          <section className="panel" aria-labelledby="add-heading">
            <h2 id="add-heading">Add combatant</h2>
            <AddCombatantForm
              encounter={encounter}
              players={players}
              turnStyle={turnStyle}
              dispatch={dispatch}
            />
          </section>
          <section className="panel" aria-labelledby="groups-heading">
            <h2 id="groups-heading">Groups</h2>
            {/* The key clears its messages, such as "already here", when another fight opens. */}
            <GroupsPanel
              key={openFightId(state) ?? 'quick-fight'}
              groups={groups}
              encounter={encounter}
              players={players}
              turnStyle={turnStyle}
              dispatch={dispatch}
            />
          </section>
        </aside>
      </main>
    </div>
  )
}
