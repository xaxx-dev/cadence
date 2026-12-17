import { AddCombatantForm } from './components/AddCombatantForm'
import { GroupsPanel } from './components/GroupsPanel'
import { InitiativeList } from './components/InitiativeList'
import { TurnControls } from './components/TurnControls'
import { useAppState } from './state/useAppState'

export default function App() {
  const { state, dispatch, canUndo } = useAppState()
  const { encounter, groups } = state

  return (
    <div className="app">
      <header className="app__header">
        <h1>Cadence</h1>
        <p className="tagline">Initiative tracker</p>
      </header>

      <main className="app__main">
        <section className="panel panel--tracker" aria-labelledby="tracker-heading">
          <h2 id="tracker-heading">Initiative</h2>
          <TurnControls encounter={encounter} canUndo={canUndo} dispatch={dispatch} />
          <InitiativeList encounter={encounter} dispatch={dispatch} />
        </section>

        <aside className="sidebar">
          <section className="panel" aria-labelledby="add-heading">
            <h2 id="add-heading">Add combatant</h2>
            <AddCombatantForm encounter={encounter} dispatch={dispatch} />
          </section>
          <section className="panel" aria-labelledby="groups-heading">
            <h2 id="groups-heading">Groups</h2>
            <GroupsPanel groups={groups} encounter={encounter} dispatch={dispatch} />
          </section>
        </aside>
      </main>
    </div>
  )
}
