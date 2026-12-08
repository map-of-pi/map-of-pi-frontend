import Image from 'next/image'
import React from 'react'
import WhiteIcon from "../../../../public/images/membership/Member_icon_white.svg"
import GreenIcon from "../../../../public/images/membership/Member_icon_green.svg"
import GoldIcon from "../../../../public/images/membership/Member_icon_gold.svg"
import DoubleGoldIcon from "../../../../public/images/membership/Member_icon_double_gold.svg"
import TripleGoldIcon from "../../../../public/images/membership/Member_icon_triple_gold.svg"
import { MembershipClassType, VoucherRewardType } from '@/constants/types'

function MembershipIcon({ category, className, styleComponent, size = 17 }: {
  category: VoucherRewardType,
  className?: string,
  styleComponent?: any,
  size?: number
}) {
  const HandleMembership = (category: VoucherRewardType) => {
    switch (category) {
      case MembershipClassType.TRIPLE_GOLD:
        return TripleGoldIcon
      case MembershipClassType.DOUBLE_GOLD:
        return DoubleGoldIcon
      case MembershipClassType.GOLD:
        return GoldIcon
      case MembershipClassType.GREEN:
        return GreenIcon
      case MembershipClassType.WHITE:
        return WhiteIcon
      default:
        return null
    }
  }

  const icon = HandleMembership(category);
  if (!icon) return null; // Don't render anything for casual members

  const aspectRatio = icon.width / icon.height;
  const width = Math.round(aspectRatio * size);

  return (
    <div
    className={`relative inline-block ${className || ''}`}
    style={{
      height: `${size}px`,
      width: `${width}px`,
      flexShrink: 0,
      ...styleComponent
    }}
    >
    <Image src={icon} alt={category} fill style={{ objectFit: 'contain' }}/>
    </div>
  )
}

export default MembershipIcon
