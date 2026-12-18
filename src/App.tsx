import { AddCombatantForm } from './components/AddCombatantForm'
import { GroupsPanel } from './components/GroupsPanel'
import { InitiativeList } from './components/InitiativeList'
import { PlayersPanel } from './components/PlayersPanel'
import { SpotlightControls } from './components/SpotlightControls'
import { TurnControls } from './components/TurnControls'
import { TurnStyleSwitch } from './components/TurnStyleSwitch'
import { useAppState } from './state/useAppState'

export default function App() {
  const { state, dispatch, canUndo } = useAppState()
  const { encounter, groups, players, turnStyle } = state
  const spotlight = turnStyle === 'spotlight'
  const Controls = spotlight ? SpotlightControls : TurnControls

  return (
    <div className="app">
      <header className="app__header">
        <h1>Cadence</h1>
        <p className="tagline">Initiative tracker</p>
      </header>

      <main className="app__main">
        <section className="panel panel--table" aria-labelledby="table-heading">
          <h2 id="table-heading">At the table</h2>
          <PlayersPanel players={players} encounter={encounter} turnStyle={turnStyle} dispatch={dispatch} />
        </section>
        <section className="panel panel--tracker" aria-labelledby="tracker-heading">
          <h2 id="tracker-heading">{spotlight ? 'Spotlight' : 'Initiative'}</h2>
          <TurnStyleSwitch turnStyle={turnStyle} dispatch={dispatch} />
          <Controls encounter={encounter} players={players} canUndo={canUndo} dispatch={dispatch} />
          <InitiativeList encounter={encounter} players={players} turnStyle={turnStyle} dispatch={dispatch} />
        </section>

        <aside className="sidebar">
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
            <GroupsPanel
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
