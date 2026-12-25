import DataSettings from '../components/DataSettings'
import Layout from '../components/Layout'
import SecuritySettings from '../components/SecuritySettings'

export default function Privacy() {
  return (
    <Layout>
      <div className="space-y-8">
        <h1 className="text-2xl lg:text-3xl font-bold text-app">Privacy, Data & Backup</h1>
        <DataSettings />
        <SecuritySettings />
      </div>
    </Layout>
  )
}
