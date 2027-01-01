// Sweep a studio-lit chrome tube along a trefoil and ease the curve into a circle.
#include <cmath>
#include <cstdio>
#include <algorithm>
using namespace std;
struct V {
 double x,y,z;
 V operator+(V a)const{return {x+a.x,y+a.y,z+a.z};}
 V operator*(double a)const{return {x*a,y*a,z*a};}
 V cross(V a)const{return {y*a.z-z*a.y,z*a.x-x*a.z,x*a.y-y*a.x};}
 V unit()const{return *this*(1/sqrt(x*x+y*y+z*z));}
 V turn(double a,double b)const{
 double u=x*cos(a)-z*sin(a),w=x*sin(a)+z*cos(a);
 return {u,y*cos(b)-w*sin(b),w*cos(b)+y*sin(b)};
 }
};
const int W=720;
float depth[W*W];
unsigned char rgb[W*W*3];
double sq(double x){return x*x;}
int main(){
 for(int f=0;f<480;f++){
 double t=f/30.,m=clamp((t-10.8)/2.7,0.,1.);m=m*m*(3-2*m);
 fill(depth,depth+W*W,-999.);
 fill(rgb,rgb+W*W*3,0);
 auto path=[&](double a){
 V p={sin(a)+2*sin(2*a),cos(a)-2*cos(2*a),-sin(3*a)};
 V q={2.42*sin(2*a),-2.42*cos(2*a),0};
 return (p*(1-m)+q*m).turn(t*.68*(1-m)+.42*m,.46*sin(t*.91));
 };
 for(int j=0;j<2100;j++){
 double a=j*6.2831853/2100;
 V c=path(a),d=(path(a+.001)+c*(-1)).unit(),u=d.cross({0,0,1}).unit(),v=d.cross(u);
 for(int k=0;k<300;k++){
 double b=k*6.2831853/300;
 V n=u*cos(b)+v*sin(b),p=c+n*(.52+.08*sin(3*a+t));
 double zoom=(86+6*cos(t*1.5)+12*m)*12/(12-p.z);
 int x=360+p.x*zoom,y=360+p.y*zoom;
 if(x<1||x>=W-2||y<1||y>=W-2)continue;
 V r=n*(2*n.z)+V{0,0,-1};
 double h=r.y+.28*r.x+.14*sin(t*1.3);
 double l=.065+.84*exp(-sq((h+.55)*4))+.54*exp(-sq((h-.33)*9))+.81*exp(-sq((r.x+.56)*13))+.42*exp(-sq((h-.93)*23));
 double blue=exp(-sq((h+.12)*5)),gold=exp(-sq((r.x-.8)*8));
 int R=min(255.,228*l+62*gold+15*blue),G=min(255.,243*l+35*gold+65*blue),B=min(255.,255*l+186*blue);
 for(int yy=y-1;yy<=y+1;yy++)for(int xx=x-1;xx<=x+1;xx++){
 int i=yy*W+xx;if(depth[i]>p.z)continue;
 depth[i]=p.z;rgb[i*3]=R;rgb[i*3+1]=G;rgb[i*3+2]=B;
 }
 }
 }
 fwrite(rgb,1,sizeof(rgb),stdout);
 }
}
