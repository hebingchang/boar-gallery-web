import {
  Button, Divider, Dropdown,
  DropdownItem, DropdownMenu, DropdownTrigger, Link,
  Listbox,
  ListboxItem,
  Navbar,
  NavbarBrand,
  NavbarContent,
  NavbarItem, NavbarMenu, NavbarMenuItem, NavbarMenuToggle, Spacer
} from "@heroui/react";
import useDarkMode from "../hooks/useDarkMode.ts";
import { TbBook, TbHome, TbLogout, TbMap, TbMoon, TbPhotoPlus, TbSun, TbUserCircle } from "react-icons/tb";
import { useLocation, useNavigate } from "react-router";
import AnimatedOutlet from "../components/animated_outlet.tsx";
import { LoadingContext } from "../contexts/loading";
import { useEffect, useState } from "react";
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

const routes = [
  { route: '/', text: 'sidebar.home', icon: <TbHome size={22}/> },
  { route: '/shuin', text: 'sidebar.shuin', icon: <TbBook size={22}/> },
  { route: '/map', text: 'sidebar.map', icon: <TbMap size={22}/> },
]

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
        <div aria-hidden="true"
             className="fixed hidden dark:md:block dark:opacity-70 -bottom-[40%] -left-[20%] pointer-events-none">
          <img src={gradLeft}
               className="relative opacity-0 shadow-black/5 data-[loaded=true]:opacity-100 shadow-none transition-transform-opacity motion-reduce:transition-none duration-300! rounded-large"
               alt="left background" data-loaded="true"/>
        </div>

        <div aria-hidden="true"
             className="fixed hidden dark:md:block dark:opacity-70 -top-[80%] -right-[60%] 2xl:-top-[60%] 2xl:-right-[45%] rotate-12 pointer-events-none">
          <img src={gradRight}
               className="relative opacity-0 shadow-black/5 data-[loaded=true]:opacity-100 shadow-none transition-transform-opacity motion-reduce:transition-none duration-300! rounded-large"
               alt="right background" data-loaded="true"/>
        </div>

        <main
          className={`${darkMode.value ? 'dark' : ''} text-foreground scrollbar-hide`}>
          <Navbar onMenuOpenChange={setIsMenuOpen} isMenuOpen={isMenuOpen}>
            <NavbarBrand>
              <Link className="font-bold text-inherit text-logo" href='/'>Boar Gallery</Link>
            </NavbarBrand>
            <NavbarContent justify="end">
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
              <NavbarItem className={`${isMenuOpen ? '' : 'hidden'} sm:flex`}>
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
              <NavbarItem className={`${isMenuOpen ? '' : 'hidden'} sm:flex`}>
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

            <NavbarMenu>
              {
                routes.map((r) => (
                  <NavbarMenuItem key={r.route}>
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

              <NavbarMenuItem key='lucky'>
                <Link
                  className="w-full pt-3 font-bold"
                  size="lg"
                  onPress={async () => {
                    const id = (await axios.get<Response<number>>('https://api.gallery.boar.ac.cn/photos/lucky')).data.payload
                    navigate(`/photo/${id}`)
                    setIsMenuOpen(false)
                  }}
                  color='foreground'
                >
                  <FaDice size={22}/>
                  <Spacer x={2}/>
                  {t('sidebar.lucky')}
                </Link>
              </NavbarMenuItem>

              <Divider className='mt-4 mb-4'/>

              <div className='text-tiny text-default-400'>
                <p>{t('copyright.reserved', { year: dayjs().year() })}</p>
                <p className='mt-2'>{t('copyright.description')}</p>
              </div>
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
                      className="px-4 py-3"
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
