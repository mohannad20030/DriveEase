import { createFeature, deleteFeature, listFeatures, updateFeature } from '../../api/featureApi'
import LookupManager from '../../components/common/LookupManager'
import PageTitle from '../../components/common/PageTitle'

// The page where the admin manages the features.
export default function AdminFeaturesPage() {
  return (
    <>
      <PageTitle eyebrow="Fleet" title="Features" lead="Equipment you can tick on each car, like GPS, Bluetooth or parking sensors." />
      <LookupManager noun="Feature" load={listFeatures} create={createFeature} update={updateFeature} remove={deleteFeature} />
    </>
  )
}
