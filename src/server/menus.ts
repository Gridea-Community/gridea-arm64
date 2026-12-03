import Model from './model'
import { IMenu } from './interfaces/menu'

export default class Menus extends Model {
  list() {
    const menus = this.$posts.data.menus
    return menus
  }

  public async saveMenu(menu: IMenu) {
    const menus = await this.$posts.data.menus
    if (typeof menu.index === 'number') {
      const { index } = menu
      delete menu.index
      menus[index] = menu
    } else {
      delete menu.index
      menus.push(menu)
    }

    this.$posts.data.menus = menus
    this.$posts.write()
    return menus
  }

  public async saveMenus(menus: IMenu[]) {
    this.$posts.data.menus = menus
    this.$posts.write()
    return menus
  }

  public async deleteMenu(menuValue: string) {
    const menu = this.$posts.data.menus.filter((item: any) => item.name === menuValue)
    this.$posts.data.menus = this.$posts.data.menus.filter((item: any) => item.name !== menuValue)
    this.$posts.write()
    return menu
  }
}
