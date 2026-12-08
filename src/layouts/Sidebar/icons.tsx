import { IconGallery } from '@/components/Svg/IconGallery'
import { IconTools } from '@/components/Svg/IconTools'
import { IconTraining } from '@/components/Svg/IconTraining'
import { IconReports } from '@/components/Svg/IconReports'
import { IconHome } from '@/components/Svg/IconHome'
import { IconServices } from '@/components/Svg/IconServices'
import { IconPosts } from '@/components/Svg/IconPosts'
import { IconSetting } from '@/components/Svg/IconSetting'
import { IconCardPos } from '@/components/Svg/IconCardPos'
import { ProjectorIcon, ClipboardCheckIcon, MessageCircleMoreIcon, GiftIcon, TrophyIcon, FilterIcon, UsersRoundIcon, CalendarDaysIcon, GalleryVerticalEndIcon } from 'lucide-react'

export const ICONS: { [key: string]: React.FC } = {
    'home': IconHome,
    'gallery': IconGallery,
    'settings': IconSetting,
    'tasks': IconTools,
    'services': IconServices,
    'trainings': IconTraining,
    'reportUploads': IconReports,
    'posts': IconPosts,
    'templates': ProjectorIcon,
    'finances': IconCardPos,
    'reportsMonitor': ClipboardCheckIcon,
    'chat': MessageCircleMoreIcon,
    'sales': GiftIcon,
    'challenges': TrophyIcon,
    'funnel': FilterIcon,
    'prospects': UsersRoundIcon,
    'social': CalendarDaysIcon,
    'strategyBank': GalleryVerticalEndIcon,
}
