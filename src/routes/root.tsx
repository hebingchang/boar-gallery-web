import {
  Button, Divider, Dropdown,
  DropdownItem, DropdownMenu, DropdownTrigger, Link,
  Listbox,
  ListboxItem,
  Navbar,
  NavbarBrand,
  NavbarContent,
  NavbarItem, NavbarMenu, NavbarMenuItem, NavbarMenuToggle, Spacer, Spinner
} from "@heroui/react";
import type { Variants } from "framer-motion";
import useDarkMode from "../hooks/useDarkMode.ts";
import { TbBook, TbHome, TbLogout, TbMap, TbMoon, TbPhotoPlus, TbSun, TbUserCircle } from "react-icons/tb";
import { useLocation, useNavigate } from "react-router";
import AnimatedOutlet from "../components/animated_outlet.tsx";
import { LoadingContext } from "../contexts/loading";
import { type CSSProperties, useEffect, useState } from "react";
import { MapToken, MapTokenContext, MapType } from "../contexts/map_token.tsx";
import axios from "axios";
import { Response } from "../models/gallery.ts";
import { HiOutlineTranslate } from "react-icons/hi";
import { useTranslation } from "react-i18next";
import dayjs from "../utils/dayjs.ts";
import gradLeft from '../assets/gradients/left.png';
import gradRight from '../assets/gradients/right.png';
import { FaDice } from "react-icons/fa6";
import useAuth from "../hooks/useAuth.ts";
import useMediaQuery from "../hooks/useMediaQuery.tsx";

const routes = [
  { route: '/', text: 'sidebar.home', icon: <TbHome size={22}/> },
  { route: '/shuin', text: 'sidebar.shuin', icon: <TbBook size={22}/> },
  { route: '/map', text: 'sidebar.map', icon: <TbMap size={22}/> },
]

// The mobile menu is one frosted sheet over the whole screen (.menu-sheet in
// index.css) that fades in under the soft scroll edge, instead of a panel
// sliding down under a bar that switches style on its own. These variants
// replace HeroUI's height animation: the list fades in with the sheet and out
// ahead of it (timings in index.css, same curve as --ease-sheet), and its rows
// settle in one after another with the CSS animation on .menu-row. Framer
// variants can't do the rows: HeroUI's list is a lazily loaded `m.ul`, and
// rows animated from it stayed at their initial state.
const sheetEase = [0.32, 0.72, 0, 1] as const;
const menuMotion: { variants: Variants } = {
  variants: {
    enter: { opacity: 1, transition: { duration: 0.3, ease: sheetEase } },
    exit: { opacity: 0, transition: { duration: 0.15, ease: sheetEase } },
  },
};
const menuRow = (index: number) => ({
  className: 'menu-row',
  style: { '--row': index } as CSSProperties,
});

export default function Root() {
  const darkMode = useDarkMode();

  useEffect(() => {
    axios.get<Response<string>>('https://api.gallery.boar.ac.cn/geo/ip').then(async (res) => {
      if (res.data.payload === 'CN') {
        // mapbox
        axios.get<Response<string>>('https://api.gallery.boar.ac.cn/mapbox/token').then((res) => {
          setToken({ type: MapType.MapBox, token: res.data.payload })
        })
      } else {
        // apple map
        axios.get<Response<string>>('https://api.gallery.boar.ac.cn/mapkit-js/token').then((res) => {
          setToken({ type: MapType.Apple, token: res.data.payload })
        })
      }
    })
  }, [])

  const [loading, setLoading] = useState(false)
  const [token, setToken] = useState<MapToken>()
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { t, i18n } = useTranslation()
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isMapPage = pathname === '/map' || pathname.startsWith('/map/') || pathname === '/cluster';
  const { session, logout } = useAuth();

  // The toggle is hidden from `sm` up, so a menu left open by rotating a
  // phone to landscape would have no way to close: close it there.
  const isWide = useMediaQuery('(min-width: 640px)');
  useEffect(() => {
    if (isWide) setIsMenuOpen(false);
  }, [isWide]);

  // The lucky pick waits on the API (often a second or two): keep the menu
  // open with a spinner on the row, then close it as the photo opens.
  const [luckyLoading, setLuckyLoading] = useState(false);
  const openLuckyFromMenu = async () => {
    if (luckyLoading) return;
    setLuckyLoading(true);
    try {
      const id = (await axios.get<Response<number>>('https://api.gallery.boar.ac.cn/photos/lucky')).data.payload
      navigate(`/photo/${id}`)
      setIsMenuOpen(false)
    } finally {
      setLuckyLoading(false);
    }
  };
  const sidebarFooter = <div className='-mx-1'>
    <Divider className='mt-4 mb-4'/>

    <div className='text-tiny text-default-300 px-4'>
      <p>{t('copyright.reserved', { year: dayjs().year() })}</p>
      <p className='mt-2'>{t('copyright.description')}</p>
    </div>
  </div>;

  return (
    <MapTokenContext.Provider value={{ token, setToken }}>
      <LoadingContext.Provider value={{ loading, setLoading }}>
        {/* dark-mode glows: shown by opacity, not display, so they fade with a
            theme change (`theme-changing` in index.css) */}
        <div aria-hidden="true"
             className="fixed hidden md:block opacity-0 dark:opacity-70 -bottom-[40%] -left-[20%] pointer-events-none">
          <img src={gradLeft}
               className="relative opacity-0 shadow-black/5 data-[loaded=true]:opacity-100 shadow-none transition-transform-opacity motion-reduce:transition-none duration-300! rounded-large"
               alt="left background" data-loaded="true"/>
        </div>

        <div aria-hidden="true"
             className="fixed hidden md:block opacity-0 dark:opacity-70 -top-[80%] -right-[60%] 2xl:-top-[60%] 2xl:-right-[45%] rotate-12 pointer-events-none">
          <img src={gradRight}
               className="relative opacity-0 shadow-black/5 data-[loaded=true]:opacity-100 shadow-none transition-transform-opacity motion-reduce:transition-none duration-300! rounded-large"
               alt="right background" data-loaded="true"/>
        </div>

        <main
          className={`${darkMode.value ? 'dark' : ''} text-foreground scrollbar-hide`}>
          {/* The navbar itself is always transparent. Under it, the soft
              scroll edge; while the mobile menu is open, the frosted sheet
              fades in over the whole screen, under the edge (earlier in the
              DOM at the same z-index). See index.css. */}
          <div aria-hidden="true" className="menu-sheet z-30" data-open={isMenuOpen}/>
          <div aria-hidden="true" className="scroll-edge-soft z-30">
            <span/><span/><span/><span/><span/><span/>
          </div>
          <Navbar
            onMenuOpenChange={setIsMenuOpen}
            isMenuOpen={isMenuOpen}
            isBlurred={false}
            classNames={{
              base: 'bg-transparent',
              menu: 'bg-transparent',
            }}
          >
            <NavbarBrand>
              <Link color="foreground" className="font-bold wordmark" href='/'>Boar Gallery</Link>
            </NavbarBrand>
            <NavbarContent justify="end">
              {/* below `sm` the language and theme buttons join the bar only
                  while the menu is open, fading with the sheet (index.css) */}
              {
                session ?
                  <NavbarItem>
                    <Dropdown placement="bottom-end">
                      <DropdownTrigger>
                        <Button
                          isIconOnly
                          variant="light"
                          aria-label={t('auth.author_menu')}
                        >
                          <TbUserCircle size={24}/>
                        </Button>
                      </DropdownTrigger>
                      <DropdownMenu aria-label={t('auth.author_menu')} variant="flat">
                        <DropdownItem
                          key="author"
                          isReadOnly
                          textValue={session.author.name}
                          className="h-14 gap-2"
                          startContent={<TbUserCircle className="text-default-500" size={28}/>}
                        >
                          <p className="text-tiny text-default-400">{t('auth.signed_in_as')}</p>
                          <p className="font-semibold">{session.author.name}</p>
                        </DropdownItem>
                        <DropdownItem
                          key="upload-photo"
                          startContent={<TbPhotoPlus size={19}/>}
                          onPress={() => navigate('/author-upload')}
                        >
                          {t('upload.menu')}
                        </DropdownItem>
                        <DropdownItem
                          key="logout"
                          color="danger"
                          startContent={<TbLogout size={19}/>}
                          onPress={logout}
                        >
                          {t('auth.logout')}
                        </DropdownItem>
                      </DropdownMenu>
                    </Dropdown>
                  </NavbarItem>
                  : null
              }
              <NavbarItem className={`bar-menu-item ${isMenuOpen ? '' : 'hidden'} sm:flex`}>
                <Dropdown>
                  <DropdownTrigger>
                    <Button isIconOnly variant="light">
                      <HiOutlineTranslate size={20}/>
                    </Button>
                  </DropdownTrigger>
                  <DropdownMenu
                    aria-label="Single selection example"
                    variant="flat"
                    disallowEmptySelection
                    selectionMode="single"
                    selectedKeys={[i18n.language]}
                    onSelectionChange={(l) => i18n.changeLanguage((l as Set<string>).values().next().value)}
                  >
                    <DropdownItem key="zh-CN">简体中文</DropdownItem>
                    <DropdownItem key="en">English</DropdownItem>
                    <DropdownItem key="ja">日本語</DropdownItem>
                  </DropdownMenu>
                </Dropdown>
              </NavbarItem>
              <NavbarItem className={`bar-menu-item ${isMenuOpen ? '' : 'hidden'} sm:flex`}>
                <Button isIconOnly variant="flat" onPress={darkMode.toggle}>
                  {
                    darkMode.value ?
                      <TbSun size={24}/>
                      :
                      <TbMoon size={20}/>
                  }
                </Button>
              </NavbarItem>
              <NavbarMenuToggle className="sm:hidden ml-2"/>
            </NavbarContent>

            <NavbarMenu motionProps={menuMotion}>
              {
                routes.map((r, i) => (
                  <NavbarMenuItem key={r.route} {...menuRow(i)}>
                    <Link
                      className="w-full pt-3 font-bold"
                      size="lg"
                      onPress={() => {
                        navigate(r.route)
                        setIsMenuOpen(false)
                      }}
                      color='foreground'
                    >
                      {r.icon}
                      <Spacer x={2}/>
                      {t(r.text)}
                    </Link>
                  </NavbarMenuItem>
                ))
              }

              <NavbarMenuItem key='lucky' {...menuRow(routes.length)}>
                <Link
                  className="w-full pt-3 font-bold"
                  size="lg"
                  aria-busy={luckyLoading}
                  onPress={openLuckyFromMenu}
                  color='foreground'
                >
                  {
                    luckyLoading ?
                      <Spinner size="sm" color="current" classNames={{ wrapper: 'size-[22px]' }}/>
                      :
                      <FaDice size={22}/>
                  }
                  <Spacer x={2}/>
                  {t('sidebar.lucky')}
                </Link>
              </NavbarMenuItem>

              {/* divider and notice as before, in one <li> so the list stays
                  valid; mb-6 = mb-4 plus the list's gap-2 */}
              <li {...menuRow(routes.length + 1)}>
                <Divider className='mt-4 mb-6'/>
                <div className='text-tiny text-default-400'>
                  <p>{t('copyright.reserved', { year: dayjs().year() })}</p>
                  <p className='mt-2'>{t('copyright.description')}</p>
                </div>
              </li>
            </NavbarMenu>
          </Navbar>

          <div
            className="mx-auto grid w-full max-w-[1024px] grid-cols-1"
            style={{ minHeight: 'calc(100dvh - 4rem)' }}
          >
            <aside className="sticky top-20 z-20 col-start-1 row-start-1 hidden w-64 self-start flex-col md:flex">
              <Listbox
                aria-label="Boar Gallery"
                variant="flat"
                bottomContent={sidebarFooter}
                classNames={{
                  base: `rounded-large pb-4 transition-[background-color,box-shadow,backdrop-filter] duration-300 ease-out motion-reduce:transition-none ${
                    isMapPage
                      ? 'bg-content1/80 shadow-medium backdrop-blur-md'
                      : 'bg-transparent shadow-none backdrop-blur-none'
                  }`
                }}
              >
                {
                  [...routes.map((r) => (
                    <ListboxItem
                      key={r.route}
                      href={r.route}
                      // a link: its own colour, not an inherited one (see `theme-changing` in index.css)
                      className="px-4 py-3 text-foreground"
                      startContent={r.icon}
                    >
                      <p className="text-medium font-bold">{t(r.text)}</p>
                    </ListboxItem>
                  )),
                    <ListboxItem
                      key='lucky'
                      onPress={async () => {
                        const id = (await axios.get<Response<number>>('https://api.gallery.boar.ac.cn/photos/lucky')).data.payload
                        navigate(`/photo/${id}`)
                      }}
                      className="px-4 py-3"
                      startContent={<FaDice size={22}/>}
                    >
                      <p className="text-medium font-bold">{t('sidebar.lucky')}</p>
                    </ListboxItem>
                  ]
                }
              </Listbox>
            </aside>
            <div className='col-start-1 row-start-1 w-full min-w-0 md:pl-64'>
              <AnimatedOutlet/>
            </div>
          </div>
        </main>
      </LoadingContext.Provider>
    </MapTokenContext.Provider>
  );
}
