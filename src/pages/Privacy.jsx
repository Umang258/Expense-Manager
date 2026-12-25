import DataSettings from '../components/DataSettings'
import Layout from '../components/Layout'
import SecuritySettings from '../components/SecuritySettings'

export default function Privacy() {
  return (
    <Layout>
      <div className="space-y-8">
        <h1 className="text-2xl font-semibold text-app">Privacy, Data & Backup</h1>
        <DataSettings />
        <SecuritySettings />
      </div>
    </Layout>
  )
}
