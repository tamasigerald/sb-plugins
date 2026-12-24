import type { Asset, SelectAsset } from '@storyblok/field-plugin'
import { type FunctionComponent, useState } from 'react'

const AssetSelector: FunctionComponent<{ selectAsset: SelectAsset }> = ({
  selectAsset,
}) => {
  const [asset, setAsset] = useState<Asset | undefined>()

  const handleSelectAsset = async () => {
    setAsset(await selectAsset())
  }

  const removeAsset = async () => {
    setAsset(undefined)
  }

  return (
    <div className="asset-selector">
      <h2>Asset Selector</h2>
      {asset && (
        <img
          src={asset.filename}
          alt="Selected Asset"
        />
      )}
      {asset && (
        <button
          type="button"
          className="btn w-full"
          onClick={removeAsset}
        >
          Remove Asset
        </button>
      )}
      {!asset && (
        <button
          type="button"
          className="btn w-full"
          onClick={handleSelectAsset}
        >
          Select Asset
        </button>
      )}
    </div>
  )
}

export default AssetSelector
