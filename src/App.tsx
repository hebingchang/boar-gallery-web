import { HeroUIProvider, Spinner } from "@heroui/react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { lazy, Suspense } from "react";
import Root from "./routes/root.tsx";
import Index from "./routes";
import MapShell from "./routes/map.tsx";
import Photo from "./routes/photo.tsx";
import Prefecture from "./routes/prefecture.tsx";
import "./App.css"
import ShuinList from "./routes/shuin_list.tsx";
import ShuinPage from "./routes/shuin.tsx";
import { DarkModeProvider } from "./contexts/dark_mode_provider.tsx";
import { AuthProvider } from "./contexts/auth_provider.tsx";
import AuthorLogin from "./routes/author_login.tsx";

const AuthorUpload = lazy(() => import("./routes/author_upload.tsx"));
const AuthorPhotoEdit = lazy(() => import("./routes/author_photo_edit.tsx"));

function App() {
  const navigate = useNavigate();

  return (
    <DarkModeProvider>
      <HeroUIProvider navigate={navigate}>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Root/>}>
              <Route path="" element={<Index/>}/>
              <Route path="author-login" element={<AuthorLogin/>}/>
              <Route
                path="author-upload"
                element={
                  <Suspense fallback={<div className="flex min-h-64 items-center justify-center"><Spinner/></div>}>
                    <AuthorUpload/>
                  </Suspense>
                }
              />
              <Route path="map" element={<MapShell/>}>
                <Route path="prefecture/:prefectureId" element={<Prefecture/>}/>
                <Route path="prefecture/:prefectureId/city/:cityId" element={<Prefecture/>}/>
              </Route>
              <Route path="shuin" element={<ShuinList/>}/>
              {/* the photo view used to live here; keep old links working */}
              <Route path="cluster" element={<Navigate to="/map?view=photos" replace/>}/>
              <Route path="photo/:id" element={<Photo/>}/>
              <Route
                path="photo/:id/edit"
                element={
                  <Suspense fallback={<div className="flex min-h-64 items-center justify-center"><Spinner/></div>}>
                    <AuthorPhotoEdit/>
                  </Suspense>
                }
              />
              <Route path="shuin/:id" element={<ShuinPage/>}/>
              <Route path="prefecture/:prefectureId" element={<Prefecture/>}/>
              <Route path="prefecture/:prefectureId/city/:cityId" element={<Prefecture/>}/>
            </Route>
          </Routes>
        </AuthProvider>
      </HeroUIProvider>
    </DarkModeProvider>
  )
}

export default App
