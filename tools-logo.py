from PIL import Image, ImageDraw, ImageFont
im=Image.new("RGB",(400,400),"#0b3d91"); dr=ImageDraw.Draw(im)
dr.rounded_rectangle([40,40,360,360],radius=60,fill="#1558d6")
dr.line([110,160,290,160],fill="white",width=22); dr.polygon([(290,125),(335,160),(290,195)],fill="white")
dr.line([110,245,290,245],fill="#9fe3ff",width=22); dr.polygon([(110,210),(65,245),(110,280)],fill="#9fe3ff")
try: f=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",44)
except: f=ImageFont.load_default()
dr.text((200,320),"SwapRail",fill="white",font=f,anchor="mm")
im.save("assets/logo-400.png"); im.save("public/logo-400.png"); print(im.size)
